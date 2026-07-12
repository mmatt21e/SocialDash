// Deterministic demo-data generator. Everything is derived from a seeded PRNG
// keyed on the demo account, so repeated syncs return identical external ids
// (exercising the dedupe path) while different accounts get distinct content.
// No network access: avatars and media are generated inline as SVG data URIs.

import type {
  AnalyticsResult,
  NormalizedConversation,
  NormalizedMessage,
  NormalizedNotification,
  NormalizedPost,
  SocialProfile,
} from "@/server/providers/types";

function hashString(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)] as T;
const between = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

const AVATAR_COLORS = ["#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626", "#0891b2", "#c026d3"];

export function svgAvatar(name: string, colorSeed = 0): string {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const color = AVATAR_COLORS[(hashString(name) + colorSeed) % AVATAR_COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="${color}"/><text x="32" y="41" font-family="sans-serif" font-size="24" font-weight="600" fill="white" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function svgMedia(seed: number): string {
  const rng = mulberry32(seed);
  const a = AVATAR_COLORS[Math.floor(rng() * AVATAR_COLORS.length)];
  const b = AVATAR_COLORS[Math.floor(rng() * AVATAR_COLORS.length)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/><circle cx="${100 + rng() * 400}" cy="${80 + rng() * 240}" r="${40 + rng() * 60}" fill="white" opacity="0.25"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PEOPLE = [
  ["Maya Chen", "mayachen"],
  ["Jonas Weber", "jonasweber"],
  ["Priya Patel", "priyapatel"],
  ["Liam O'Brien", "liamobrien"],
  ["Sofia Rossi", "sofiarossi"],
  ["Ken Tanaka", "kentanaka"],
  ["Amara Okafor", "amaraokafor"],
  ["Lucas Martin", "lucasmartin"],
  ["Emma Larsen", "emmalarsen"],
  ["Diego Alvarez", "diegoalvarez"],
] as const;

const POST_TEXTS = [
  "Our new single-origin Ethiopia roast just dropped — tasting notes of blueberry, jasmine and dark chocolate. ☕",
  "Behind the scenes at the roastery this morning. The first batch of the day always smells the best.",
  "We're hiring baristas for our downtown location! Full training provided, great coffee guaranteed.",
  "Weekend tip: for a sweeter cold brew, try a 1:8 ratio and steep for 18 hours in the fridge.",
  "Thank you for 10,000 followers! To celebrate, 20% off all beans this week with code TENK.",
  "Meet our head roaster Dana — 12 years of coffee obsession and it shows in every cup.",
  "New café playlist is live. Yes, it includes that one song you always Shazam at the counter.",
  "Latte art class this Saturday, 10am. Beginners welcome. Aprons and oat milk provided.",
  "Sustainability update: our packaging is now 100% compostable, including the valve.",
  "Which brew method are you team for? V60, Chemex, AeroPress or espresso — fight it out below.",
  "Rainy Monday = double shot kind of day. What's your order this morning?",
  "We visited our partner farm in Huila, Colombia last month. Full story on the blog.",
  "Flash sale: all cold brew kits 30% off today only. Link in bio.",
  "The seasonal maple oat latte returns October 1st. You have been warned.",
  "Customer photo of the week 📸 — thanks for sharing your setup!",
  "PSA: we now open at 7am on weekends. Your Saturday just got better.",
] as const;

const COMMENT_TEXTS = [
  "This is amazing! ☕",
  "Just tried it — absolutely worth the hype.",
  "When is this coming to the online store?",
  "Best coffee in town, hands down.",
  "Can you do a decaf version?",
  "Ordered two bags immediately.",
  "The packaging looks gorgeous.",
  "My morning is not the same without this.",
] as const;

const DM_OPENERS = [
  "Hi! Do you ship internationally?",
  "Hey, my order #4821 arrived damaged — can you help?",
  "Is the café dog-friendly?",
  "Do you offer wholesale pricing for offices?",
  "What are your holiday opening hours?",
  "Love your beans! Any subscription discount?",
  "Can I book the back room for a small event?",
  "Which grinder setting do you recommend for V60?",
] as const;

export interface DemoAccountFixture {
  externalId: string;
  platform: string; // which real platform this demo account simulates
  displayName: string;
  handle: string;
}

export const DEMO_ACCOUNT_FIXTURES: DemoAccountFixture[] = [
  { externalId: "demo-facebook-page", platform: "facebook", displayName: "Aurora Coffee Co.", handle: "auroracoffee" },
  { externalId: "demo-instagram-biz", platform: "instagram", displayName: "Aurora Coffee", handle: "auroracoffee" },
  { externalId: "demo-x-account", platform: "x", displayName: "Aurora Coffee Co.", handle: "auroracoffee" },
  { externalId: "demo-linkedin-org", platform: "linkedin", displayName: "Aurora Coffee Co.", handle: "aurora-coffee-co" },
  { externalId: "demo-youtube-channel", platform: "youtube", displayName: "Aurora Coffee", handle: "AuroraCoffee" },
  { externalId: "demo-tiktok-account", platform: "tiktok", displayName: "Aurora Coffee", handle: "auroracoffee" },
  { externalId: "demo-reddit-account", platform: "reddit", displayName: "u/auroracoffee", handle: "auroracoffee" },
  { externalId: "demo-mastodon-account", platform: "mastodon", displayName: "Aurora Coffee", handle: "aurora@mastodon.example" },
  { externalId: "demo-bluesky-account", platform: "bluesky", displayName: "Aurora Coffee", handle: "auroracoffee.bsky.social" },
  { externalId: "demo-threads-account", platform: "threads", displayName: "Aurora Coffee", handle: "auroracoffee" },
];

const HOUR = 3600 * 1000;

export function demoProfile(fixture: DemoAccountFixture): SocialProfile {
  const rng = mulberry32(hashString(`${fixture.externalId}:profile`));
  return {
    externalId: fixture.externalId,
    displayName: fixture.displayName,
    handle: fixture.handle,
    bio: "Small-batch specialty coffee, roasted daily. ☕ Demo account — sample data only.",
    avatarUrl: svgAvatar(fixture.displayName, hashString(fixture.platform)),
    profileUrl: undefined,
    followerCount: between(rng, 4_000, 180_000),
    followingCount: between(rng, 50, 900),
    postCount: between(rng, 120, 2_400),
  };
}

export function demoPosts(fixture: DemoAccountFixture, now: Date, count = 40): NormalizedPost[] {
  const rng = mulberry32(hashString(`${fixture.externalId}:posts`));
  const posts: NormalizedPost[] = [];
  for (let i = 0; i < count; i++) {
    const hasMedia = rng() < 0.45;
    const isVideo = hasMedia && rng() < 0.25;
    const text = pick(rng, POST_TEXTS);
    // Deterministic content; timestamps spaced ~6-30h apart back from `now`.
    const ageHours = i * between(rng, 6, 30) + between(rng, 0, 5);
    posts.push({
      externalId: `${fixture.externalId}-post-${i}`,
      type: isVideo ? "VIDEO" : hasMedia ? "IMAGE" : rng() < 0.15 ? "LINK" : "TEXT",
      authorName: fixture.displayName,
      authorHandle: fixture.handle,
      authorAvatarUrl: svgAvatar(fixture.displayName, hashString(fixture.platform)),
      text,
      mediaUrls: hasMedia ? [svgMedia(hashString(`${fixture.externalId}-media-${i}`))] : [],
      linkUrl: rng() < 0.2 ? "https://example.com/blog/aurora-coffee" : undefined,
      permalink: `https://example.com/${fixture.platform}/${fixture.handle}/posts/${i}`,
      likeCount: between(rng, 5, 4200),
      commentCount: between(rng, 0, 240),
      shareCount: between(rng, 0, 130),
      viewCount: isVideo ? between(rng, 500, 250_000) : undefined,
      publishedAt: new Date(now.getTime() - ageHours * HOUR),
    });
  }
  return posts;
}

const NOTIFICATION_KINDS = ["MENTION", "REPLY", "COMMENT", "REACTION", "FOLLOW", "REPOST"] as const;

export function demoNotifications(
  fixture: DemoAccountFixture,
  now: Date,
  count = 25,
): NormalizedNotification[] {
  const rng = mulberry32(hashString(`${fixture.externalId}:notifications`));
  const items: NormalizedNotification[] = [];
  for (let i = 0; i < count; i++) {
    const kind = pick(rng, NOTIFICATION_KINDS);
    const [actorName, actorHandle] = pick(rng, PEOPLE);
    const ageHours = i * between(rng, 1, 9) + rng() * 2;
    items.push({
      externalId: `${fixture.externalId}-notif-${i}`,
      kind,
      actorName,
      actorHandle,
      actorAvatarUrl: svgAvatar(actorName, i),
      text:
        kind === "FOLLOW"
          ? `${actorName} started following you`
          : kind === "REACTION"
            ? `${actorName} liked your post`
            : kind === "REPOST"
              ? `${actorName} shared your post`
              : pick(rng, COMMENT_TEXTS),
      targetPermalink: `https://example.com/${fixture.platform}/${fixture.handle}/posts/${between(rng, 0, 20)}`,
      priority: kind === "MENTION" || kind === "REPLY" ? 1 : 0,
      occurredAt: new Date(now.getTime() - ageHours * HOUR),
    });
  }
  return items;
}

export function demoConversations(
  fixture: DemoAccountFixture,
  now: Date,
  count = 8,
): NormalizedConversation[] {
  const rng = mulberry32(hashString(`${fixture.externalId}:dms`));
  const conversations: NormalizedConversation[] = [];
  for (let i = 0; i < count; i++) {
    const [name, handle] = pick(rng, PEOPLE);
    const opener = pick(rng, DM_OPENERS);
    const startedHoursAgo = i * between(rng, 4, 40) + 1;
    const startedAt = now.getTime() - startedHoursAgo * HOUR;
    const replied = rng() < 0.6;
    const messages: NormalizedMessage[] = [
      {
        externalId: `${fixture.externalId}-dm-${i}-0`,
        senderName: name,
        isInbound: true,
        text: opener,
        sentAt: new Date(startedAt),
      },
    ];
    if (replied) {
      messages.push({
        externalId: `${fixture.externalId}-dm-${i}-1`,
        senderName: fixture.displayName,
        isInbound: false,
        text: "Thanks for reaching out! Let me check and get right back to you.",
        sentAt: new Date(startedAt + between(rng, 1, 3) * HOUR),
      });
      messages.push({
        externalId: `${fixture.externalId}-dm-${i}-2`,
        senderName: name,
        isInbound: true,
        text: "Great, thank you! 🙏",
        sentAt: new Date(startedAt + between(rng, 4, 8) * HOUR),
      });
    }
    const last = messages[messages.length - 1]!;
    conversations.push({
      externalId: `${fixture.externalId}-dm-${i}`,
      participantName: name,
      participantHandle: handle,
      participantAvatar: svgAvatar(name, i * 3),
      lastMessageAt: last.sentAt,
      unreadCount: last.isInbound && rng() < 0.5 ? 1 : 0,
      messages,
    });
  }
  return conversations;
}

const METRICS = ["followers", "impressions", "reach", "engagement", "likes", "video_views", "link_clicks"] as const;

export function demoAnalytics(
  fixture: DemoAccountFixture,
  from: Date,
  to: Date,
): AnalyticsResult {
  const rng = mulberry32(hashString(`${fixture.externalId}:analytics`));
  const base: Record<string, number> = {
    followers: between(rng, 4_000, 150_000),
    impressions: between(rng, 3_000, 60_000),
    reach: between(rng, 2_000, 40_000),
    engagement: between(rng, 100, 4_000),
    likes: between(rng, 80, 3_000),
    video_views: between(rng, 500, 30_000),
    link_clicks: between(rng, 20, 900),
  };
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / (24 * HOUR)));
  const series = METRICS.map((metric) => {
    const points: Array<{ date: string; value: number }> = [];
    let value = base[metric]!;
    for (let d = 0; d <= days; d++) {
      const date = new Date(from.getTime() + d * 24 * HOUR);
      // followers trend upward; activity metrics oscillate with weekly rhythm
      const weekday = date.getUTCDay();
      const weekendBoost = weekday === 6 || weekday === 0 ? 1.15 : 1;
      if (metric === "followers") {
        value += between(rng, -20, Math.max(30, Math.floor(value * 0.004)));
      } else {
        value = base[metric]! * weekendBoost * (0.7 + rng() * 0.6);
      }
      points.push({ date: date.toISOString().slice(0, 10), value: Math.round(value) });
    }
    return { metric, points };
  });
  return { series };
}
