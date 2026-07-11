import type { OrgRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { forbidden } from "@/lib/errors";

// Authorization primitives. Every service function that touches
// organization-scoped data calls one of these first — permission checks live
// on the server for every protected operation, never in the client.

const ROLE_RANK: Record<OrgRole, number> = {
  OWNER: 70,
  ADMIN: 60,
  MANAGER: 50,
  CONTENT_CREATOR: 40,
  SUPPORT_AGENT: 40,
  ANALYST: 30,
  READ_ONLY: 10,
};

export function roleAtLeast(role: OrgRole, minimum: OrgRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/**
 * Verifies the user belongs to the organization (optionally with a minimum
 * role) and returns the membership. Throws 403 otherwise — deliberately not
 * 404, the caller never learns whether the org exists.
 */
export async function requireMembership(
  userId: string,
  organizationId: string,
  minimumRole: OrgRole = "READ_ONLY",
) {
  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  if (!membership || !roleAtLeast(membership.role, minimumRole)) throw forbidden();
  return membership;
}

/** The user's primary (first-joined) organization. Users always have one. */
export async function getPrimaryOrganization(userId: string) {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { organization: true },
  });
  if (!membership) throw forbidden();
  return membership.organization;
}
