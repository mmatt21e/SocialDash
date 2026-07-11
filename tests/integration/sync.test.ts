import { beforeAll, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { registerUser } from "@/server/services/users";
import { connectDemoAccounts } from "@/server/services/accounts";
import { syncAccount } from "@/server/sync";
import { getFeed, getAnalytics } from "@/server/services/social";

let userId: string;
let accountId: string;

beforeAll(async () => {
  await resetDb();
  const user = await registerUser({ email: "sync@example.com", password: "password-abc-1", name: "Sync" });
  userId = user.id;
  const [id] = await connectDemoAccounts(userId, ["demo-instagram-biz"]);
  accountId = id!;
});

describe("synchronization layer", () => {
  it("deduplicates posts across repeated syncs (stable external ids)", async () => {
    const before = await prisma.socialPost.count({ where: { connectedAccountId: accountId } });
    expect(before).toBeGreaterThan(0);
    const result = await syncAccount(accountId, { force: true });
    expect(result.status).toBe("synced");
    const after = await prisma.socialPost.count({ where: { connectedAccountId: accountId } });
    expect(after).toBe(before);
  });

  it("skips fresh accounts instead of re-fetching", async () => {
    const result = await syncAccount(accountId, { maxAgeSec: 3600 });
    expect(result.status).toBe("skipped_fresh");
  });

  it("prevents concurrent syncs of the same account via lock", async () => {
    await cache.acquireLock(`sync:${accountId}`, 30);
    try {
      const result = await syncAccount(accountId, { force: true });
      expect(result.status).toBe("locked");
    } finally {
      await cache.releaseLock(`sync:${accountId}`);
    }
  });

  it("records sync jobs and last sync time", async () => {
    const account = await prisma.connectedAccount.findUniqueOrThrow({ where: { id: accountId } });
    expect(account.lastSyncAt).not.toBeNull();
    const jobs = await prisma.syncJob.findMany({ where: { connectedAccountId: accountId } });
    expect(jobs.some((j) => j.status === "SUCCEEDED")).toBe(true);
  });

  it("preserves notification read state across re-syncs", async () => {
    const notification = await prisma.socialNotification.findFirstOrThrow({
      where: { connectedAccountId: accountId },
    });
    await prisma.socialNotification.update({ where: { id: notification.id }, data: { isRead: true } });
    await syncAccount(accountId, { force: true });
    const again = await prisma.socialNotification.findUniqueOrThrow({ where: { id: notification.id } });
    expect(again.isRead).toBe(true);
  });

  it("marks the account as errored when the provider fails, and keeps serving cached data", async () => {
    // Point the account at a fixture that doesn't exist to simulate a
    // partial/failed provider response.
    await prisma.connectedAccount.update({
      where: { id: accountId },
      data: { externalId: "demo-broken-account" },
    });
    const result = await syncAccount(accountId, { force: true });
    expect(result.status).toBe("failed");
    const account = await prisma.connectedAccount.findUniqueOrThrow({ where: { id: accountId } });
    expect(account.status).not.toBe("CONNECTED");
    expect(account.lastSyncError).toBeTruthy();

    // Reads still work from the normalized store (stale data, not a crash)
    // and surface sync status so the UI can show stale/error indicators.
    const feed = await getFeed(userId, { accountIds: [accountId], limit: 5 });
    expect(feed.posts.length).toBeGreaterThan(0);
    expect(feed.sync[accountId]!.syncError).toBeTruthy();

    // Restore for other tests.
    await prisma.connectedAccount.update({
      where: { id: accountId },
      data: { externalId: "demo-instagram-biz", status: "CONNECTED", lastSyncError: null },
    });
  });

  it("aggregates analytics from the normalized metric store", async () => {
    const analytics = await getAnalytics(userId, {
      accountIds: [accountId],
      metrics: ["followers", "engagement"],
      days: 30,
    });
    const followers = analytics.series.find((s) => s.metric === "followers");
    expect(followers).toBeDefined();
    expect(followers!.points.length).toBeGreaterThan(20);
  });
});
