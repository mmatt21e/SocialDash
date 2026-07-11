import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { audit } from "@/lib/audit";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { generateToken } from "@/lib/crypto";
import { getProvider } from "@/server/providers/registry";
import { storeTokens } from "@/server/providers/credentials";
import { DEMO_ACCOUNT_FIXTURES } from "@/server/providers/demo/data";
import { getPrimaryOrganization, requireMembership } from "@/server/services/orgs";
import { syncAccount } from "@/server/sync";

const ACCOUNT_SAFE_SELECT = {
  id: true,
  providerId: true,
  externalId: true,
  displayName: true,
  handle: true,
  avatarUrl: true,
  status: true,
  scopes: true,
  isDemo: true,
  lastSyncAt: true,
  lastSyncError: true,
  metadata: true,
  createdAt: true,
  profile: {
    select: { followerCount: true, followingCount: true, postCount: true, profileUrl: true },
  },
  credential: { select: { expiresAt: true, scope: true } }, // expiry only — never tokens
} as const;

export async function listAccounts(userId: string) {
  const org = await getPrimaryOrganization(userId);
  return prisma.connectedAccount.findMany({
    where: { organizationId: org.id },
    select: ACCOUNT_SAFE_SELECT,
    orderBy: { createdAt: "asc" },
  });
}

export async function requireAccountAccess(userId: string, accountId: string) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw notFound("Connected account");
  await requireMembership(userId, account.organizationId);
  return account;
}

/** Verifies every id belongs to one of the user's organizations. */
export async function requireAccountsAccess(userId: string, accountIds: string[]) {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId },
    select: { organizationId: true },
  });
  const orgIds = new Set(memberships.map((m) => m.organizationId));
  const accounts = await prisma.connectedAccount.findMany({
    where: { id: { in: accountIds } },
    select: { id: true, organizationId: true, lastSyncAt: true, lastSyncError: true, status: true },
  });
  if (accounts.length !== accountIds.length) throw notFound("Connected account");
  for (const account of accounts) {
    if (!orgIds.has(account.organizationId)) throw forbidden();
  }
  return accounts;
}

/** Demo connections: no external calls, fixture data only. */
export async function connectDemoAccounts(userId: string, externalIds: string[]) {
  if (process.env.DEMO_MODE !== "true" && process.env.DEMO_MODE !== "1") {
    throw badRequest("Demo mode is disabled");
  }
  const org = await getPrimaryOrganization(userId);
  await requireMembership(userId, org.id, "MANAGER");

  const provider = getProvider("demo");
  const created: string[] = [];
  for (const externalId of externalIds) {
    const fixture = DEMO_ACCOUNT_FIXTURES.find((f) => f.externalId === externalId);
    if (!fixture) throw badRequest(`Unknown demo account: ${externalId}`);
    const result = await provider.exchangeAuthorizationCode(externalId);
    const account = await prisma.connectedAccount.upsert({
      where: {
        organizationId_providerId_externalId: {
          organizationId: org.id,
          providerId: "demo",
          externalId: result.externalId,
        },
      },
      create: {
        organizationId: org.id,
        connectedById: userId,
        providerId: "demo",
        externalId: result.externalId,
        displayName: result.displayName,
        handle: result.handle,
        avatarUrl: result.avatarUrl,
        scopes: result.scopes,
        isDemo: true,
        metadata: result.metadata as object,
      },
      update: { status: "CONNECTED", lastSyncError: null },
    });
    await storeTokens(account.id, { accessToken: result.accessToken });
    await syncAccount(account.id, { force: true });
    created.push(account.id);
  }

  await seedDemoScheduledPosts(org.id, userId, created);
  audit({
    organizationId: org.id,
    userId,
    action: "account.connect_demo",
    metadata: { count: created.length },
  });
  return created;
}

/** Sample scheduled posts so calendar/scheduled widgets have content. */
async function seedDemoScheduledPosts(organizationId: string, userId: string, accountIds: string[]) {
  if (accountIds.length === 0) return;
  const existing = await prisma.scheduledPost.count({ where: { organizationId } });
  if (existing > 0) return;

  const now = Date.now();
  const DAY = 24 * 3600 * 1000;
  const samples = [
    { text: "New roast announcement — Ethiopia Guji drops Friday! ☕", offset: 2 * DAY, status: "SCHEDULED" as const },
    { text: "Weekend latte art workshop recap 🎨", offset: 4 * DAY, status: "SCHEDULED" as const },
    { text: "Behind the scenes: cupping session with our roasting team", offset: 6 * DAY, status: "DRAFT" as const },
    { text: "Customer spotlight: the home-brew setups you shared", offset: 8 * DAY, status: "PENDING_APPROVAL" as const },
    { text: "Flash sale: 25% off subscriptions, today only", offset: -1 * DAY, status: "PUBLISHED" as const },
    { text: "Holiday opening hours update", offset: -2 * DAY, status: "FAILED" as const },
  ];
  for (const sample of samples) {
    await prisma.scheduledPost.create({
      data: {
        organizationId,
        authorId: userId,
        content: { text: sample.text },
        status: sample.status,
        scheduledFor: new Date(now + sample.offset),
        publishedAt: sample.status === "PUBLISHED" ? new Date(now + sample.offset) : undefined,
        failureReason: sample.status === "FAILED" ? "Simulated provider outage (demo)" : undefined,
        targets: {
          create: accountIds.slice(0, 3).map((id) => ({
            connectedAccountId: id,
            status: sample.status === "PUBLISHED" ? "published" : "pending",
          })),
        },
      },
    });
  }
}

export async function disconnectAccount(userId: string, accountId: string) {
  const account = await requireAccountAccess(userId, accountId);
  await requireMembership(userId, account.organizationId, "MANAGER");
  try {
    await getProvider(account.providerId).revokeConnection(accountId);
  } catch {
    // Provider-side revocation is best-effort; local deletion always proceeds.
  }
  // Cascade removes credentials, posts, notifications, metrics, conversations.
  await prisma.connectedAccount.delete({ where: { id: accountId } });
  audit({
    organizationId: account.organizationId,
    userId,
    action: "account.disconnect",
    targetType: "ConnectedAccount",
    targetId: accountId,
    metadata: { providerId: account.providerId },
  });
}

export async function triggerManualSync(userId: string, accountId: string) {
  await requireAccountAccess(userId, accountId);
  return syncAccount(accountId, { force: true });
}

// --- OAuth connection flow (state created server-side, single-use) ---------

const OAUTH_STATE_TTL_SEC = 600;

export async function beginOAuthConnect(userId: string, providerId: string) {
  const org = await getPrimaryOrganization(userId);
  await requireMembership(userId, org.id, "MANAGER");
  const provider = getProvider(providerId);
  const state = generateToken(24);
  await cache.set(
    `oauth-state:${state}`,
    JSON.stringify({ userId, providerId, organizationId: org.id }),
    OAUTH_STATE_TTL_SEC,
  );
  const url = await provider.getAuthorizationUrl(userId, state);
  return { url };
}

export async function completeOAuthConnect(input: {
  userId: string;
  providerId: string;
  code: string;
  state: string;
}) {
  const stored = await cache.get(`oauth-state:${input.state}`);
  await cache.del(`oauth-state:${input.state}`); // single use
  if (!stored) throw badRequest("Invalid or expired OAuth state");
  const parsed = JSON.parse(stored) as { userId: string; providerId: string; organizationId: string };
  if (parsed.userId !== input.userId || parsed.providerId !== input.providerId) {
    throw badRequest("OAuth state mismatch");
  }

  const provider = getProvider(input.providerId);
  const result = await provider.exchangeAuthorizationCode(input.code);

  const account = await prisma.connectedAccount.upsert({
    where: {
      organizationId_providerId_externalId: {
        organizationId: parsed.organizationId,
        providerId: input.providerId,
        externalId: result.externalId,
      },
    },
    create: {
      organizationId: parsed.organizationId,
      connectedById: input.userId,
      providerId: input.providerId,
      externalId: result.externalId,
      displayName: result.displayName,
      handle: result.handle,
      avatarUrl: result.avatarUrl,
      scopes: result.scopes,
      metadata: result.metadata as object,
    },
    update: {
      status: "CONNECTED",
      lastSyncError: null,
      displayName: result.displayName,
      handle: result.handle,
      avatarUrl: result.avatarUrl,
      scopes: result.scopes,
    },
  });
  await storeTokens(account.id, {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt: result.tokenExpiresAt,
    scope: result.scopes.join(" "),
  });
  await syncAccount(account.id, { force: true });
  audit({
    organizationId: parsed.organizationId,
    userId: input.userId,
    action: "account.connect",
    targetType: "ConnectedAccount",
    targetId: account.id,
    metadata: { providerId: input.providerId },
  });
  return account.id;
}
