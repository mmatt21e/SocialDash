import type { PostType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAccountsAccess } from "@/server/services/accounts";
import { getPrimaryOrganization } from "@/server/services/orgs";
import { ensureFresh, DEFAULT_MAX_AGE_SEC } from "@/server/sync";

// Read paths for widget data. All reads go through the normalized store —
// widgets bound to the same account share the same synced rows, so N widgets
// never mean N provider calls.

export interface SyncMeta {
  lastSyncAt: string | null;
  isStale: boolean;
  syncError: string | null;
  status: string;
}

async function syncMetaFor(accountIds: string[]): Promise<Record<string, SyncMeta>> {
  const accounts = await prisma.connectedAccount.findMany({
    where: { id: { in: accountIds } },
    select: { id: true, lastSyncAt: true, lastSyncError: true, status: true },
  });
  const meta: Record<string, SyncMeta> = {};
  for (const a of accounts) {
    meta[a.id] = {
      lastSyncAt: a.lastSyncAt?.toISOString() ?? null,
      isStale:
        !a.lastSyncAt || Date.now() - a.lastSyncAt.getTime() > 2 * DEFAULT_MAX_AGE_SEC * 1000,
      syncError: a.lastSyncError,
      status: a.status,
    };
  }
  return meta;
}

export async function getFeed(
  userId: string,
  query: {
    accountIds: string[];
    keyword?: string;
    types?: string[];
    since?: Date;
    until?: Date;
    cursor?: string;
    limit: number;
  },
) {
  await requireAccountsAccess(userId, query.accountIds);
  await ensureFresh(query.accountIds);

  const where: Prisma.SocialPostWhereInput = {
    connectedAccountId: { in: query.accountIds },
  };
  if (query.keyword) where.text = { contains: query.keyword, mode: "insensitive" };
  if (query.types?.length) where.type = { in: query.types as PostType[] };
  if (query.since || query.until) {
    where.publishedAt = { gte: query.since, lte: query.until };
  }
  // Cursor = id of the last item of the previous page.
  const posts = await prisma.socialPost.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    include: {
      connectedAccount: {
        select: { id: true, providerId: true, displayName: true, handle: true, metadata: true },
      },
      savedBy: { where: { userId }, select: { id: true } },
    },
  });
  const hasMore = posts.length > query.limit;
  const page = hasMore ? posts.slice(0, query.limit) : posts;
  return {
    posts: page.map((p) => ({
      id: p.id,
      externalId: p.externalId,
      type: p.type,
      authorName: p.authorName,
      authorHandle: p.authorHandle,
      authorAvatarUrl: p.authorAvatarUrl,
      text: p.text,
      mediaUrls: p.mediaUrls,
      linkUrl: p.linkUrl,
      permalink: p.permalink,
      likeCount: p.likeCount,
      commentCount: p.commentCount,
      shareCount: p.shareCount,
      viewCount: p.viewCount,
      publishedAt: p.publishedAt.toISOString(),
      isSaved: p.savedBy.length > 0,
      account: p.connectedAccount,
    })),
    nextCursor: hasMore ? page[page.length - 1]!.id : null,
    sync: await syncMetaFor(query.accountIds),
  };
}

export async function getNotifications(
  userId: string,
  query: { accountIds: string[]; kinds?: string[]; unreadOnly?: boolean; limit?: number },
) {
  await requireAccountsAccess(userId, query.accountIds);
  await ensureFresh(query.accountIds);

  const notifications = await prisma.socialNotification.findMany({
    where: {
      connectedAccountId: { in: query.accountIds },
      ...(query.kinds?.length ? { kind: { in: query.kinds as never } } : {}),
      ...(query.unreadOnly ? { isRead: false } : {}),
    },
    orderBy: { occurredAt: "desc" },
    take: query.limit ?? 30,
    include: {
      connectedAccount: {
        select: { id: true, providerId: true, displayName: true, metadata: true },
      },
    },
  });
  return {
    notifications: notifications.map((n) => ({
      id: n.id,
      kind: n.kind,
      actorName: n.actorName,
      actorHandle: n.actorHandle,
      actorAvatarUrl: n.actorAvatarUrl,
      text: n.text,
      targetPermalink: n.targetPermalink,
      isRead: n.isRead,
      priority: n.priority,
      occurredAt: n.occurredAt.toISOString(),
      account: n.connectedAccount,
    })),
    sync: await syncMetaFor(query.accountIds),
  };
}

export async function markNotificationsRead(userId: string, notificationIds: string[]) {
  // Scope the update to accounts the user can access; ids outside it no-op.
  const notifications = await prisma.socialNotification.findMany({
    where: { id: { in: notificationIds } },
    select: { id: true, connectedAccountId: true },
  });
  const accountIds = [...new Set(notifications.map((n) => n.connectedAccountId))];
  if (accountIds.length === 0) return { updated: 0 };
  await requireAccountsAccess(userId, accountIds);
  const result = await prisma.socialNotification.updateMany({
    where: { id: { in: notificationIds } },
    data: { isRead: true },
  });
  return { updated: result.count };
}

export async function getAnalytics(
  userId: string,
  query: { accountIds: string[]; metrics: string[]; days: number },
) {
  await requireAccountsAccess(userId, query.accountIds);
  await ensureFresh(query.accountIds);

  const from = new Date(Date.now() - query.days * 24 * 3600 * 1000);
  const rows = await prisma.socialMetric.findMany({
    where: {
      connectedAccountId: { in: query.accountIds },
      metric: { in: query.metrics },
      date: { gte: from },
    },
    orderBy: { date: "asc" },
    include: { connectedAccount: { select: { id: true, displayName: true, metadata: true } } },
  });

  // Shape for charts: per metric, per day, summed across selected accounts.
  const byMetric: Record<string, Record<string, number>> = {};
  for (const row of rows) {
    const day = row.date.toISOString().slice(0, 10);
    byMetric[row.metric] ??= {};
    byMetric[row.metric]![day] = (byMetric[row.metric]![day] ?? 0) + row.value;
  }
  const series = Object.entries(byMetric).map(([metric, days]) => ({
    metric,
    points: Object.entries(days)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, value: Math.round(value) })),
  }));
  return { series, sync: await syncMetaFor(query.accountIds) };
}

export async function getInbox(
  userId: string,
  query: { accountIds: string[]; unreadOnly?: boolean; status?: string },
) {
  await requireAccountsAccess(userId, query.accountIds);
  await ensureFresh(query.accountIds);

  const conversations = await prisma.socialConversation.findMany({
    where: {
      connectedAccountId: { in: query.accountIds },
      ...(query.unreadOnly ? { unreadCount: { gt: 0 } } : {}),
      ...(query.status ? { status: query.status as never } : {}),
    },
    orderBy: { lastMessageAt: "desc" },
    take: 30,
    include: {
      messages: { orderBy: { sentAt: "asc" }, take: 20 },
      connectedAccount: {
        select: { id: true, providerId: true, displayName: true, metadata: true },
      },
    },
  });
  return { conversations, sync: await syncMetaFor(query.accountIds) };
}

export async function updateConversation(
  userId: string,
  conversationId: string,
  patch: { status?: "OPEN" | "RESOLVED" | "SNOOZED"; snoozedUntil?: Date | null },
) {
  const conversation = await prisma.socialConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, connectedAccountId: true },
  });
  if (!conversation) return null;
  await requireAccountsAccess(userId, [conversation.connectedAccountId]);
  return prisma.socialConversation.update({
    where: { id: conversationId },
    data: { status: patch.status, snoozedUntil: patch.snoozedUntil },
  });
}

export async function getScheduledPosts(userId: string) {
  const org = await getPrimaryOrganization(userId);
  const posts = await prisma.scheduledPost.findMany({
    where: { organizationId: org.id },
    orderBy: { scheduledFor: "asc" },
    include: {
      targets: {
        include: {
          connectedAccount: {
            select: { id: true, providerId: true, displayName: true, metadata: true },
          },
        },
      },
      approval: { select: { status: true } },
    },
  });
  return { posts };
}

export async function toggleSavedPost(userId: string, postId: string) {
  const post = await prisma.socialPost.findUnique({
    where: { id: postId },
    select: { id: true, connectedAccountId: true },
  });
  if (!post) return { saved: false };
  await requireAccountsAccess(userId, [post.connectedAccountId]);
  const existing = await prisma.savedPost.findUnique({
    where: { userId_postId: { userId, postId } },
  });
  if (existing) {
    await prisma.savedPost.delete({ where: { id: existing.id } });
    return { saved: false };
  }
  await prisma.savedPost.create({ data: { userId, postId } });
  return { saved: true };
}
