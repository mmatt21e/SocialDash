import { hash } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { badRequest } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { createDashboardFromTemplate } from "@/server/services/dashboards";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${base || "workspace"}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  ipAddress?: string;
}) {
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw badRequest("An account with this email already exists");

  const passwordHash = await hash(input.password, 12);
  const user = await prisma.user.create({
    data: { email, name: input.name, passwordHash },
  });
  await ensureUserBootstrapped(user.id);

  audit({
    userId: user.id,
    action: "user.register",
    targetType: "User",
    targetId: user.id,
    ipAddress: input.ipAddress,
  });
  return { id: user.id, email: user.email, name: user.name };
}

/**
 * Guarantees the user has a personal organization (as OWNER) and at least one
 * dashboard. Safe to call repeatedly; used by both credential registration
 * and SSO first sign-in.
 */
export async function ensureUserBootstrapped(userId: string): Promise<void> {
  const membership = await prisma.organizationMember.findFirst({ where: { userId } });
  if (membership) return;

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const org = await prisma.organization.create({
    data: {
      name: user.name ? `${user.name}'s workspace` : "My workspace",
      slug: slugify(user.name ?? user.email),
      isPersonal: true,
      members: { create: { userId, role: "OWNER" } },
    },
  });

  await createDashboardFromTemplate({
    userId,
    organizationId: org.id,
    templateKey: "overview",
    name: "My Dashboard",
    isDefault: true,
  });
}

/** The organization ids the user belongs to, with roles. */
export async function getMemberships(userId: string) {
  return prisma.organizationMember.findMany({
    where: { userId },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
}
