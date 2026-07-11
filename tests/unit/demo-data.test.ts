import { describe, expect, it } from "vitest";
import {
  DEMO_ACCOUNT_FIXTURES,
  demoAnalytics,
  demoConversations,
  demoNotifications,
  demoPosts,
  demoProfile,
} from "@/server/providers/demo/data";

const fixture = DEMO_ACCOUNT_FIXTURES[0]!;
const now = new Date("2026-07-01T12:00:00Z");

describe("demo data generator", () => {
  it("is deterministic per account (stable external ids for dedupe)", () => {
    const a = demoPosts(fixture, now);
    const b = demoPosts(fixture, now);
    expect(a.map((p) => p.externalId)).toEqual(b.map((p) => p.externalId));
    expect(a.map((p) => p.text)).toEqual(b.map((p) => p.text));
  });

  it("differs between accounts", () => {
    const a = demoPosts(DEMO_ACCOUNT_FIXTURES[0]!, now);
    const b = demoPosts(DEMO_ACCOUNT_FIXTURES[1]!, now);
    expect(a.map((p) => p.likeCount)).not.toEqual(b.map((p) => p.likeCount));
  });

  it("produces normalized posts with required fields and no future dates", () => {
    for (const post of demoPosts(fixture, now)) {
      expect(post.externalId).toBeTruthy();
      expect(post.authorName).toBeTruthy();
      expect(post.publishedAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(post.likeCount).toBeGreaterThanOrEqual(0);
      // Media must be inline data URIs — demo mode never contacts external hosts.
      for (const url of post.mediaUrls) expect(url.startsWith("data:image/svg+xml")).toBe(true);
    }
  });

  it("generates notifications with priority for mentions/replies", () => {
    const notifications = demoNotifications(fixture, now);
    expect(notifications.length).toBeGreaterThan(0);
    for (const n of notifications) {
      if (n.kind === "MENTION" || n.kind === "REPLY") expect(n.priority).toBe(1);
      else expect(n.priority).toBe(0);
    }
  });

  it("generates conversations with chronological messages", () => {
    for (const convo of demoConversations(fixture, now)) {
      const times = convo.messages.map((m) => m.sentAt.getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(convo.lastMessageAt.getTime()).toBe(times[times.length - 1]);
    }
  });

  it("covers the requested analytics range with one point per day", () => {
    const from = new Date("2026-06-01T00:00:00Z");
    const to = new Date("2026-06-30T00:00:00Z");
    const { series } = demoAnalytics(fixture, from, to);
    expect(series.map((s) => s.metric)).toContain("followers");
    for (const s of series) {
      expect(s.points).toHaveLength(30);
      expect(s.points[0]!.date).toBe("2026-06-01");
    }
  });

  it("provides a profile for every fixture", () => {
    for (const f of DEMO_ACCOUNT_FIXTURES) {
      const profile = demoProfile(f);
      expect(profile.displayName).toBeTruthy();
      expect(profile.followerCount).toBeGreaterThan(0);
    }
  });
});
