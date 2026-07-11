import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { badRequest, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import type { WidgetLayouts } from "@/lib/schemas";
import { requireMembership } from "@/server/services/orgs";
import { requireDashboardAccess, saveVersion } from "@/server/services/dashboards";

const DEFAULT_SIZES: Record<string, { w: number; h: number; minW: number; minH: number }> = {
  feed: { w: 4, h: 7, minW: 3, minH: 4 },
  notifications: { w: 4, h: 6, minW: 3, minH: 4 },
  analytics: { w: 6, h: 5, minW: 3, minH: 3 },
  inbox: { w: 6, h: 7, minW: 4, minH: 4 },
  scheduled: { w: 6, h: 6, minW: 4, minH: 4 },
  composer: { w: 5, h: 6, minW: 3, minH: 4 },
  monitoring: { w: 6, h: 6, minW: 3, minH: 3 },
  trending: { w: 4, h: 6, minW: 3, minH: 3 },
  bookmarks: { w: 4, h: 6, minW: 3, minH: 3 },
  notes: { w: 4, h: 5, minW: 2, minH: 3 },
  rss: { w: 4, h: 6, minW: 3, minH: 3 },
  link: { w: 3, h: 3, minW: 2, minH: 2 },
};

async function requireWidgetAccess(
  userId: string,
  widgetId: string,
  minimumRole: "READ_ONLY" | "CONTENT_CREATOR" = "CONTENT_CREATOR",
) {
  const widget = await prisma.widget.findUnique({
    where: { id: widgetId },
    include: { dashboard: true },
  });
  if (!widget) throw notFound("Widget");
  await requireMembership(userId, widget.dashboard.organizationId, minimumRole);
  return widget;
}

/** Tenant isolation: a widget may only bind accounts of its own organization. */
async function assertAccountInOrg(connectedAccountId: string, organizationId: string) {
  const account = await prisma.connectedAccount.findUnique({
    where: { id: connectedAccountId },
    select: { organizationId: true },
  });
  if (!account || account.organizationId !== organizationId) {
    throw badRequest("Connected account does not belong to this workspace");
  }
}

/** Bottom-of-grid placement per breakpoint for newly added widgets. */
function placeAtBottom(
  existing: Array<{ layouts: unknown }>,
  size: { w: number; h: number },
): WidgetLayouts {
  const maxY = (bp: "desktop" | "tablet" | "mobile") =>
    existing.reduce((max, w) => {
      const item = (w.layouts as WidgetLayouts | null)?.[bp];
      return item ? Math.max(max, item.y + item.h) : max;
    }, 0);
  return {
    desktop: { x: 0, y: maxY("desktop"), w: size.w, h: size.h },
    tablet: { x: 0, y: maxY("tablet"), w: Math.min(8, size.w), h: size.h },
    mobile: { x: 0, y: maxY("mobile"), w: 4, h: size.h },
  };
}

export interface WidgetInput {
  type: string;
  title: string;
  providerId?: string;
  connectedAccountId?: string | null;
  layouts?: WidgetLayouts;
  minW?: number;
  minH?: number;
  refreshIntervalSec?: number;
  density?: "COMPACT" | "COMFORTABLE" | "DETAILED";
  config?: Record<string, unknown>;
}

export async function addWidget(userId: string, dashboardId: string, input: WidgetInput) {
  const dashboard = await requireDashboardAccess(userId, dashboardId, "CONTENT_CREATOR");
  if (input.connectedAccountId) {
    await assertAccountInOrg(input.connectedAccountId, dashboard.organizationId);
  }
  const existing = await prisma.widget.findMany({
    where: { dashboardId },
    select: { layouts: true },
  });
  const size = DEFAULT_SIZES[input.type] ?? { w: 4, h: 5, minW: 2, minH: 2 };

  const widget = await prisma.widget.create({
    data: {
      dashboardId,
      type: input.type,
      title: input.title,
      providerId: input.providerId,
      connectedAccountId: input.connectedAccountId ?? undefined,
      layouts: (input.layouts ?? placeAtBottom(existing, size)) as object,
      minW: input.minW ?? size.minW,
      minH: input.minH ?? size.minH,
      refreshIntervalSec: input.refreshIntervalSec ?? 300,
      density: input.density ?? "COMFORTABLE",
      config: (input.config ?? {}) as object,
    },
    include: { connectedAccount: { select: { id: true, providerId: true, displayName: true, handle: true, avatarUrl: true, status: true, isDemo: true, lastSyncAt: true, metadata: true } } },
  });
  audit({
    organizationId: dashboard.organizationId,
    userId,
    action: "widget.create",
    targetType: "Widget",
    targetId: widget.id,
    metadata: { type: input.type, dashboardId },
  });
  return widget;
}

export async function updateWidget(
  userId: string,
  widgetId: string,
  patch: Partial<WidgetInput> & { isMinimized?: boolean; isLocked?: boolean },
) {
  const widget = await requireWidgetAccess(userId, widgetId);
  if (patch.connectedAccountId) {
    await assertAccountInOrg(patch.connectedAccountId, widget.dashboard.organizationId);
  }
  const data: Prisma.WidgetUpdateInput = {
    title: patch.title,
    layouts: patch.layouts as object | undefined,
    isMinimized: patch.isMinimized,
    isLocked: patch.isLocked,
    density: patch.density,
    refreshIntervalSec: patch.refreshIntervalSec,
    config: patch.config as object | undefined,
  };
  if (patch.connectedAccountId !== undefined) {
    data.connectedAccount = patch.connectedAccountId
      ? { connect: { id: patch.connectedAccountId } }
      : { disconnect: true };
  }
  return prisma.widget.update({
    where: { id: widgetId },
    data,
    include: { connectedAccount: { select: { id: true, providerId: true, displayName: true, handle: true, avatarUrl: true, status: true, isDemo: true, lastSyncAt: true, metadata: true } } },
  });
}

/** Deletes a widget and returns a snapshot the client can use for undo. */
export async function deleteWidget(userId: string, widgetId: string) {
  const widget = await requireWidgetAccess(userId, widgetId);
  await saveVersion(widget.dashboardId, "before widget delete");
  await prisma.widget.delete({ where: { id: widgetId } });
  audit({
    organizationId: widget.dashboard.organizationId,
    userId,
    action: "widget.delete",
    targetType: "Widget",
    targetId: widgetId,
    metadata: { type: widget.type, dashboardId: widget.dashboardId },
  });
  return {
    snapshot: {
      type: widget.type,
      title: widget.title,
      providerId: widget.providerId ?? undefined,
      connectedAccountId: widget.connectedAccountId,
      layouts: widget.layouts as WidgetLayouts,
      minW: widget.minW,
      minH: widget.minH,
      refreshIntervalSec: widget.refreshIntervalSec,
      density: widget.density,
      config: widget.config as Record<string, unknown>,
      dashboardId: widget.dashboardId,
    },
  };
}

export async function duplicateWidget(userId: string, widgetId: string) {
  const widget = await requireWidgetAccess(userId, widgetId);
  const layouts = widget.layouts as WidgetLayouts;
  // Offset the copy one row down so it doesn't sit exactly on the original.
  const shifted: WidgetLayouts = {
    desktop: { ...layouts.desktop, y: layouts.desktop.y + 1 },
    tablet: { ...layouts.tablet, y: layouts.tablet.y + 1 },
    mobile: { ...layouts.mobile, y: layouts.mobile.y + 1 },
  };
  return addWidget(userId, widget.dashboardId, {
    type: widget.type,
    title: `${widget.title} (copy)`,
    providerId: widget.providerId ?? undefined,
    connectedAccountId: widget.connectedAccountId,
    layouts: shifted,
    minW: widget.minW,
    minH: widget.minH,
    refreshIntervalSec: widget.refreshIntervalSec,
    density: widget.density,
    config: widget.config as Record<string, unknown>,
  });
}
