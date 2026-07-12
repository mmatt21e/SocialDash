// Client-safe platform metadata: branding, capabilities and what each
// platform requires before a real integration can go live. No secrets here.

export type ProviderCapability =
  | "feed"
  | "notifications"
  | "messages"
  | "analytics"
  | "publish"
  | "search";

export interface ProviderMeta {
  id: string;
  name: string;
  /** Brand-ish color used for icons/badges. */
  color: string;
  /** Short label rendered inside the provider badge. */
  badge: string;
  capabilities: ProviderCapability[];
  /** "live" = working adapter; "mock" = demo adapter only; */
  adapter: "live" | "mock";
  /** What is needed before the real integration can be enabled. */
  requirements: string[];
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "demo",
    name: "Demo",
    color: "#8b5cf6",
    badge: "DM",
    capabilities: ["feed", "notifications", "messages", "analytics", "publish"],
    adapter: "live",
    requirements: [],
  },
  {
    id: "mastodon",
    name: "Mastodon",
    color: "#6364ff",
    badge: "M",
    capabilities: ["feed", "notifications", "publish", "search"],
    adapter: "live",
    requirements: [
      "Register an application on your Mastodon instance (free, no review)",
    ],
  },
  {
    id: "facebook",
    name: "Facebook Pages",
    color: "#1877f2",
    badge: "f",
    capabilities: ["feed", "notifications", "messages", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Meta developer app + App Review for pages_read_engagement, pages_manage_posts",
      "Business verification for most permissions",
      "Webhooks subscription for real-time updates",
    ],
  },
  {
    id: "instagram",
    name: "Instagram Business",
    color: "#e4405f",
    badge: "IG",
    capabilities: ["feed", "notifications", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Instagram professional account linked to a Facebook Page",
      "Meta App Review for instagram_basic, instagram_content_publish, instagram_manage_insights",
    ],
  },
  {
    id: "x",
    name: "X",
    color: "#0f1419",
    badge: "X",
    capabilities: ["feed", "notifications", "messages", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Paid API tier for meaningful read access (free tier is write-only + very limited)",
      "OAuth 2.0 app with PKCE in the X developer portal",
    ],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    color: "#0a66c2",
    badge: "in",
    capabilities: ["feed", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Marketing Developer Platform approval for organization posts/analytics",
      "Community Management API approval for engagement data",
    ],
  },
  {
    id: "youtube",
    name: "YouTube",
    color: "#ff0000",
    badge: "YT",
    capabilities: ["feed", "notifications", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Google Cloud project with YouTube Data API v3 enabled (free quota)",
      "OAuth consent screen verification for production use",
      "YouTube Analytics API scope approval for channel analytics",
    ],
  },
  {
    id: "tiktok",
    name: "TikTok",
    color: "#010101",
    badge: "TT",
    capabilities: ["feed", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "TikTok for Developers app + audit before Login Kit / Display API access",
      "Content Posting API requires separate approval",
    ],
  },
  {
    id: "reddit",
    name: "Reddit",
    color: "#ff4500",
    badge: "R",
    capabilities: ["feed", "notifications", "messages", "publish", "search"],
    adapter: "mock",
    requirements: [
      "Reddit app registration (free for personal-use scripts)",
      "Commercial/high-volume API usage requires a paid agreement",
    ],
  },
  {
    id: "bluesky",
    name: "Bluesky",
    color: "#0085ff",
    badge: "BS",
    capabilities: ["feed", "notifications", "publish", "search"],
    adapter: "mock",
    requirements: [
      "App password or OAuth via AT Protocol (open, no approval needed)",
    ],
  },
  {
    id: "threads",
    name: "Threads",
    color: "#000000",
    badge: "@",
    capabilities: ["feed", "analytics", "publish"],
    adapter: "mock",
    requirements: [
      "Meta developer app with Threads API access + App Review",
    ],
  },
];

export const providerById = (id: string): ProviderMeta | undefined =>
  PROVIDERS.find((p) => p.id === id);

/** Platforms a demo account can impersonate (everything except "demo" itself). */
export const DEMO_PLATFORMS = PROVIDERS.filter((p) => p.id !== "demo").map((p) => p.id);
