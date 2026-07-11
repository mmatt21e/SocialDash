import { prisma } from "@/lib/prisma";
import { badRequest, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { generateToken, sha256 } from "@/lib/crypto";
import type { DashboardExport, WidgetLayouts } from "@/lib/schemas";
import { requireMembership, getPrimaryOrganization } from "@/server/services/orgs";
import { DASHBOARD_TEMPLATES, deriveLayouts, getTemplate } from "@/server/services/templates";

// All functions take the acting userId first and enforce organization
// membership before touching data. Dashboard ids are never trusted alone.

export async function requireDashboardAccess(
  userId: string,
  dashboardId: string,
  minimumRole: "READ_ONLY" | "CONTENT_CREATOR" | "MANAGER" = "READ_ONLY",
) {
  const dashboard = await prisma.dashboard.findUnique({ where: { id: dashboardId } });
  if (!dashboard) throw notFound("Dashboard");
  await requireMembership(userId, dashboard.organizationId, minimumRole);
  return dashboard;
}

export async function listDashboards(userId: string) {
  const org = await getPrimaryOrganization(userId);
  return prisma.dashboard.findMany({
    where: { organizationId: org.id, isTemplate: false },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { widgets: true } } },
  });
}

export async function createDashboard(
  userId: string,
  input: { name: string; description?: string; templateKey?: string },
) {
  const org = await getPrimaryOrganization(userId);
  await requireMembership(userId, org.id, "CONTENT_CREATOR");
  return createDashboardFromTemplate({
    userId,
    organizationId: org.id,
    name: input.name,
    description: input.description,
    templateKey: input.templateKey,
  });
}

export async function createDashboardFromTemplate(input: {
  userId: string;
  organizationId: string;
  name: string;
  description?: string;
  templateKey?: string;
  isDefault?: boolean;
}) {
  const template = input.templateKey ? getTemplate(input.templateKey) : undefined;
  if (input.templateKey && !template) throw badRequest("Unknown dashboard template");

  const maxOrder = await prisma.dashboard.aggregate({
    where: { organizationId: input.organizationId },
    _max: { sortOrder: true },
  });

  const dashboard = await prisma.dashboard.create({
    data: {
      organizationId: input.organizationId,
      ownerId: input.userId,
      name: input.name,
      description: input.description ?? template?.description,
      isDefault: input.isDefault ?? false,
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
      templateKey: template?.key,
      widgets: template
        ? {
            create: template.widgets.map((w, i) => ({
              type: w.type,
              title: w.title,
              layouts: deriveLayouts(w, i),
              minW: w.minW ?? 2,
              minH: w.minH ?? 2,
              config: (w.config ?? {}) as object,
            })),
          }
        : undefined,
    },
    include: { widgets: true },
  });

  audit({
    organizationId: input.organizationId,
    userId: input.userId,
    action: "dashboard.create",
    targetType: "Dashboard",
    targetId: dashboard.id,
    metadata: { template: template?.key ?? null },
  });
  return dashboard;
}

export async function getDashboardWithWidgets(userId: string, dashboardId: string) {
  const dashboard = await requireDashboardAccess(userId, dashboardId);
  return prisma.dashboard.findUniqueOrThrow({
    where: { id: dashboard.id },
    include: {
      widgets: {
        orderBy: { createdAt: "asc" },
        include: {
          connectedAccount: {
            select: { id: true, providerId: true, displayName: true, handle: true, avatarUrl: true, status: true, isDemo: true, lastSyncAt: true, metadata: true },
          },
        },
      },
    },
  });
}

export async function updateDashboard(
  userId: string,
  dashboardId: string,
  patch: { name?: string; description?: string | null; isDefault?: boolean; sortOrder?: number },
) {
  const dashboard = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  if (patch.isDefault) {
    await prisma.dashboard.updateMany({
      where: { organizationId: dashboard.organizationId, isDefault: true },
      data: { isDefault: false },
    });
  }
  const updated = await prisma.dashboard.update({ where: { id: dashboardId }, data: patch });
  audit({
    organizationId: dashboard.organizationId,
    userId,
    action: "dashboard.update",
    targetType: "Dashboard",
    targetId: dashboardId,
  });
  return updated;
}

export async function deleteDashboard(userId: string, dashboardId: string) {
  const dashboard = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  await prisma.dashboard.delete({ where: { id: dashboardId } });
  if (dashboard.isDefault) {
    const next = await prisma.dashboard.findFirst({
      where: { organizationId: dashboard.organizationId },
      orderBy: { sortOrder: "asc" },
    });
    if (next) await prisma.dashboard.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  audit({
    organizationId: dashboard.organizationId,
    userId,
    action: "dashboard.delete",
    targetType: "Dashboard",
    targetId: dashboardId,
    metadata: { name: dashboard.name },
  });
}

export async function duplicateDashboard(userId: string, dashboardId: string) {
  const source = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  const widgets = await prisma.widget.findMany({ where: { dashboardId } });
  const maxOrder = await prisma.dashboard.aggregate({
    where: { organizationId: source.organizationId },
    _max: { sortOrder: true },
  });
  const copy = await prisma.dashboard.create({
    data: {
      organizationId: source.organizationId,
      ownerId: userId,
      name: `${source.name} (copy)`,
      description: source.description,
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
      templateKey: source.templateKey,
      widgets: {
        create: widgets.map((w) => ({
          type: w.type,
          title: w.title,
          providerId: w.providerId,
          connectedAccountId: w.connectedAccountId,
          layouts: w.layouts as object,
          minW: w.minW,
          minH: w.minH,
          density: w.density,
          refreshIntervalSec: w.refreshIntervalSec,
          config: w.config as object,
        })),
      },
    },
    include: { widgets: true },
  });
  audit({
    organizationId: source.organizationId,
    userId,
    action: "dashboard.duplicate",
    targetType: "Dashboard",
    targetId: copy.id,
    metadata: { sourceId: dashboardId },
  });
  return copy;
}

/** Bulk layout write used by the debounced autosave. */
export async function applyBulkLayout(
  userId: string,
  dashboardId: string,
  layouts: Record<string, Partial<WidgetLayouts>>,
) {
  await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  const widgets = await prisma.widget.findMany({
    where: { dashboardId, id: { in: Object.keys(layouts) } },
  });
  await prisma.$transaction(
    widgets.map((widget) => {
      const patch = layouts[widget.id]!;
      const merged = { ...(widget.layouts as object), ...patch };
      return prisma.widget.update({ where: { id: widget.id }, data: { layouts: merged } });
    }),
  );
  return { updated: widgets.length };
}

export async function exportDashboard(userId: string, dashboardId: string): Promise<DashboardExport> {
  const dashboard = await requireDashboardAccess(userId, dashboardId);
  const widgets = await prisma.widget.findMany({
    where: { dashboardId },
    orderBy: { createdAt: "asc" },
  });
  return {
    version: 1,
    kind: "socialdash.dashboard",
    name: dashboard.name,
    description: dashboard.description,
    // Account bindings are intentionally omitted: they are workspace-specific
    // and must be re-linked after import.
    widgets: widgets.map((w) => ({
      type: w.type as DashboardExport["widgets"][number]["type"],
      title: w.title,
      providerId: w.providerId,
      layouts: w.layouts as DashboardExport["widgets"][number]["layouts"],
      minW: w.minW,
      minH: w.minH,
      density: w.density,
      refreshIntervalSec: w.refreshIntervalSec,
      config: w.config as Record<string, unknown>,
    })),
  };
}

export async function importDashboard(userId: string, data: DashboardExport) {
  const org = await getPrimaryOrganization(userId);
  await requireMembership(userId, org.id, "CONTENT_CREATOR");
  const maxOrder = await prisma.dashboard.aggregate({
    where: { organizationId: org.id },
    _max: { sortOrder: true },
  });
  const dashboard = await prisma.dashboard.create({
    data: {
      organizationId: org.id,
      ownerId: userId,
      name: data.name,
      description: data.description ?? undefined,
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
      widgets: {
        create: data.widgets.map((w) => ({
          type: w.type,
          title: w.title,
          providerId: w.providerId ?? undefined,
          layouts: w.layouts,
          minW: w.minW,
          minH: w.minH,
          density: w.density,
          refreshIntervalSec: w.refreshIntervalSec,
          config: w.config as object,
        })),
      },
    },
    include: { widgets: true },
  });
  audit({
    organizationId: org.id,
    userId,
    action: "dashboard.import",
    targetType: "Dashboard",
    targetId: dashboard.id,
  });
  return dashboard;
}

/** Recreates the widgets of a template-based dashboard from its template. */
export async function resetDashboard(userId: string, dashboardId: string) {
  const dashboard = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  const template = dashboard.templateKey ? getTemplate(dashboard.templateKey) : getTemplate("overview");
  if (!template) throw badRequest("This dashboard has no template to reset to");

  await saveVersion(dashboardId, "before reset");
  await prisma.widget.deleteMany({ where: { dashboardId } });
  await prisma.widget.createMany({
    data: template.widgets.map((w, i) => ({
      dashboardId,
      type: w.type,
      title: w.title,
      layouts: deriveLayouts(w, i) as object,
      minW: w.minW ?? 2,
      minH: w.minH ?? 2,
      config: (w.config ?? {}) as object,
    })),
  });
  audit({
    organizationId: dashboard.organizationId,
    userId,
    action: "dashboard.reset",
    targetType: "Dashboard",
    targetId: dashboardId,
  });
  return getDashboardWithWidgets(userId, dashboardId);
}

/** Snapshot for DashboardVersion history (restore is Phase 2 UI). */
export async function saveVersion(dashboardId: string, label?: string) {
  const widgets = await prisma.widget.findMany({ where: { dashboardId } });
  await prisma.dashboardVersion.create({
    data: {
      dashboardId,
      label,
      snapshot: {
        widgets: widgets.map((w) => ({
          type: w.type,
          title: w.title,
          providerId: w.providerId,
          connectedAccountId: w.connectedAccountId,
          layouts: w.layouts,
          minW: w.minW,
          minH: w.minH,
          density: w.density,
          refreshIntervalSec: w.refreshIntervalSec,
          config: w.config,
        })),
      } as object,
    },
  });
  // Keep the ten most recent versions per dashboard.
  const stale = await prisma.dashboardVersion.findMany({
    where: { dashboardId },
    orderBy: { createdAt: "desc" },
    skip: 10,
    select: { id: true },
  });
  if (stale.length > 0) {
    await prisma.dashboardVersion.deleteMany({ where: { id: { in: stale.map((v) => v.id) } } });
  }
}

export async function createShareLink(userId: string, dashboardId: string, expiresInDays?: number) {
  const dashboard = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  const token = generateToken(24);
  await prisma.dashboardShare.create({
    data: {
      dashboardId,
      // Only the hash is stored; the raw token appears once in the response.
      token: sha256(token),
      expiresAt: expiresInDays
        ? new Date(Date.now() + expiresInDays * 24 * 3600 * 1000)
        : undefined,
    },
  });
  audit({
    organizationId: dashboard.organizationId,
    userId,
    action: "dashboard.share",
    targetType: "Dashboard",
    targetId: dashboardId,
  });
  return { token };
}

export async function revokeShareLinks(userId: string, dashboardId: string) {
  await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  await prisma.dashboardShare.updateMany({
    where: { dashboardId },
    data: { isEnabled: false },
  });
}

/**
 * Read-only shared view. Viewing a share NEVER grants access to connected
 * accounts or live provider data — only the stored layout structure.
 */
export async function getSharedDashboard(rawToken: string) {
  const share = await prisma.dashboardShare.findUnique({
    where: { token: sha256(rawToken) },
    include: { dashboard: { include: { widgets: true } } },
  });
  if (!share || !share.isEnabled) throw notFound("Shared dashboard");
  if (share.expiresAt && share.expiresAt.getTime() < Date.now()) throw notFound("Shared dashboard");
  const { dashboard } = share;
  return {
    name: dashboard.name,
    description: dashboard.description,
    widgets: dashboard.widgets.map((w) => ({
      id: w.id,
      type: w.type,
      title: w.title,
      layouts: w.layouts,
      density: w.density,
    })),
  };
}

export const listTemplates = () =>
  DASHBOARD_TEMPLATES.map(({ key, name, description }) => ({ key, name, description }));
