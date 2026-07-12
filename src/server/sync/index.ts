import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { getProvider } from "@/server/providers/registry";
import { ProviderError } from "@/server/providers/types";

// Synchronization layer. One entry point — syncAccount — pulls provider data
// into the normalized store. Widgets never call providers directly; they read
// the normalized tables, so any number of widgets on the same account share
// one sync. A cache lock prevents concurrent workers/requests from refreshing
// the same account simultaneously.

const SYNC_LOCK_TTL_SEC = 120;
/** Data older than this is considered stale and re-synced on read. */
export const DEFAULT_MAX_AGE_SEC = 300;

export interface SyncOutcome {
  status: "synced" | "skipped_fresh" | "locked" | "failed";
  error?: string;
}

export async function syncAccount(
  accountId: string,
  opts: { force?: boolean; maxAgeSec?: number } = {},
): Promise<SyncOutcome> {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) return { status: "failed", error: "account not found" };

  const maxAge = opts.maxAgeSec ?? DEFAULT_MAX_AGE_SEC;
  if (
    !opts.force &&
    account.lastSyncAt &&
    Date.now() - account.lastSyncAt.getTime() < maxAge * 1000
  ) {
    return { status: "skipped_fresh" };
  }

  // Backoff after failures: wait 2^attempts minutes before retrying
  // automatically (manual force bypasses).
  if (!opts.force && account.lastSyncError) {
    const lastJob = await prisma.syncJob.findFirst({
      where: { connectedAccountId: accountId },
      orderBy: { createdAt: "desc" },
    });
    if (lastJob?.status === "FAILED" && lastJob.finishedAt) {
      const backoffMs = Math.min(2 ** lastJob.attempts, 60) * 60_000;
      if (Date.now() - lastJob.finishedAt.getTime() < backoffMs) {
        return { status: "failed", error: account.lastSyncError };
      }
    }
  }

  const lockKey = `sync:${accountId}`;
  const acquired = await cache.acquireLock(lockKey, SYNC_LOCK_TTL_SEC);
  if (!acquired) return { status: "locked" };

  const previousAttempts = await prisma.syncJob.count({
    where: { connectedAccountId: accountId, status: "FAILED" },
  });
  const job = await prisma.syncJob.create({
    data: {
      organizationId: account.organizationId,
      connectedAccountId: accountId,
      kind: "full",
      status: "RUNNING",
      attempts: previousAttempts + 1,
      startedAt: new Date(),
    },
  });

  try {
    const provider = getProvider(account.providerId);

    const profile = await provider.getProfile(accountId);
    await prisma.socialProfile.upsert({
      where: { connectedAccountId: accountId },
      create: { connectedAccountId: accountId, ...profileData(profile) },
      update: { ...profileData(profile), fetchedAt: new Date() },
    });

    const feed = await provider.getFeed(accountId, { limit: 40 });
    for (const post of feed.posts) {
      const data = {
        type: post.type,
        authorName: post.authorName,
        authorHandle: post.authorHandle,
        authorAvatarUrl: post.authorAvatarUrl,
        text: post.text,
        mediaUrls: post.mediaUrls,
        linkUrl: post.linkUrl,
        permalink: post.permalink,
        likeCount: post.likeCount,
        commentCount: post.commentCount,
        shareCount: post.shareCount,
        viewCount: post.viewCount,
        publishedAt: post.publishedAt,
      };
      await prisma.socialPost.upsert({
        where: {
          connectedAccountId_externalId: { connectedAccountId: accountId, externalId: post.externalId },
        },
        create: { connectedAccountId: accountId, externalId: post.externalId, ...data },
        update: { ...data, fetchedAt: new Date() },
      });
    }

    const notifications = await provider.getNotifications(accountId);
    for (const n of notifications) {
      // isRead is user state: set on create, preserved on update.
      const data = {
        kind: n.kind,
        actorName: n.actorName,
        actorHandle: n.actorHandle,
        actorAvatarUrl: n.actorAvatarUrl,
        text: n.text,
        targetPermalink: n.targetPermalink,
        priority: n.priority,
        occurredAt: n.occurredAt,
      };
      await prisma.socialNotification.upsert({
        where: {
          connectedAccountId_externalId: { connectedAccountId: accountId, externalId: n.externalId },
        },
        create: { connectedAccountId: accountId, externalId: n.externalId, isRead: false, ...data },
        update: data,
      });
    }

    if (provider.getMessages) {
      const { conversations } = await provider.getMessages(accountId, { limit: 20 });
      for (const convo of conversations) {
        const record = await prisma.socialConversation.upsert({
          where: {
            connectedAccountId_externalId: {
              connectedAccountId: accountId,
              externalId: convo.externalId,
            },
          },
          create: {
            connectedAccountId: accountId,
            externalId: convo.externalId,
            participantName: convo.participantName,
            participantHandle: convo.participantHandle,
            participantAvatar: convo.participantAvatar,
            lastMessageAt: convo.lastMessageAt,
            unreadCount: convo.unreadCount,
          },
          update: { lastMessageAt: convo.lastMessageAt, unreadCount: convo.unreadCount },
        });
        for (const message of convo.messages) {
          await prisma.socialMessage.upsert({
            where: {
              conversationId_externalId: { conversationId: record.id, externalId: message.externalId },
            },
            create: {
              conversationId: record.id,
              externalId: message.externalId,
              senderName: message.senderName,
              isInbound: message.isInbound,
              text: message.text,
              sentAt: message.sentAt,
            },
            update: {},
          });
        }
      }
    }

    if (provider.getAnalytics) {
      const to = new Date();
      const from = new Date(to.getTime() - 90 * 24 * 3600 * 1000);
      const analytics = await provider.getAnalytics(accountId, { from, to });
      for (const series of analytics.series) {
        for (const point of series.points) {
          await prisma.socialMetric.upsert({
            where: {
              connectedAccountId_metric_date: {
                connectedAccountId: accountId,
                metric: series.metric,
                date: new Date(point.date),
              },
            },
            create: {
              connectedAccountId: accountId,
              metric: series.metric,
              date: new Date(point.date),
              value: point.value,
            },
            update: { value: point.value },
          });
        }
      }
    }

    await prisma.connectedAccount.update({
      where: { id: accountId },
      data: {
        lastSyncAt: new Date(),
        lastSyncError: null,
        status: "CONNECTED",
        displayName: profile.displayName,
        handle: profile.handle,
        avatarUrl: profile.avatarUrl,
      },
    });
    await prisma.syncJob.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", finishedAt: new Date() },
    });
    logger.info("sync completed", { accountId, provider: account.providerId });
    return { status: "synced" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "sync failed";
    const kind = error instanceof ProviderError ? error.kind : "unknown";
    await prisma.connectedAccount.update({
      where: { id: accountId },
      data: {
        lastSyncError: message,
        status: kind === "auth_expired" ? "EXPIRED" : kind === "auth_revoked" ? "REVOKED" : "ERROR",
      },
    });
    await prisma.syncJob.update({
      where: { id: job.id },
      data: { status: "FAILED", error: message, finishedAt: new Date() },
    });
    logger.warn("sync failed", { accountId, provider: account.providerId, kind, error: message });
    return { status: "failed", error: message };
  } finally {
    await cache.releaseLock(lockKey);
  }
}

function profileData(profile: {
  displayName: string;
  handle?: string;
  bio?: string;
  avatarUrl?: string;
  profileUrl?: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
}) {
  return {
    displayName: profile.displayName,
    handle: profile.handle,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    profileUrl: profile.profileUrl,
    followerCount: profile.followerCount,
    followingCount: profile.followingCount,
    postCount: profile.postCount,
  };
}

/** Syncs any of the given accounts whose data is older than maxAgeSec. */
export async function ensureFresh(accountIds: string[], maxAgeSec = DEFAULT_MAX_AGE_SEC) {
  await Promise.all(accountIds.map((id) => syncAccount(id, { maxAgeSec })));
}
