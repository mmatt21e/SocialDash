import { prisma } from "@/lib/prisma";
import {
  ProviderError,
  type AnalyticsResult,
  type ConnectedAccountResult,
  type CreatePostRequest,
  type DateRange,
  type FeedOptions,
  type FeedResult,
  type MessageOptions,
  type MessageResult,
  type NormalizedNotification,
  type PostResult,
  type SocialProfile,
  type SocialProvider,
} from "@/server/providers/types";
import {
  DEMO_ACCOUNT_FIXTURES,
  demoAnalytics,
  demoConversations,
  demoNotifications,
  demoPosts,
  demoProfile,
  svgAvatar,
  type DemoAccountFixture,
} from "@/server/providers/demo/data";

// Demo provider: serves deterministic sample data with zero network access.
// The OAuth "code" for a demo connection is simply the fixture external id,
// issued by our own /api/accounts/demo endpoint.

async function resolveFixture(accountId: string): Promise<DemoAccountFixture> {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account || account.providerId !== "demo") {
    throw new ProviderError("Demo account not found", "unknown");
  }
  const fixture = DEMO_ACCOUNT_FIXTURES.find((f) => f.externalId === account.externalId);
  if (!fixture) throw new ProviderError("Unknown demo fixture", "unknown");
  return fixture;
}

export const demoProvider: SocialProvider = {
  providerId: "demo",
  displayName: "Demo",

  async getAuthorizationUrl(): Promise<string> {
    // Demo connections never leave the app; the UI posts to /api/accounts/demo.
    return "/accounts?demo=1";
  },

  async exchangeAuthorizationCode(code: string): Promise<ConnectedAccountResult> {
    const fixture = DEMO_ACCOUNT_FIXTURES.find((f) => f.externalId === code);
    if (!fixture) throw new ProviderError("Unknown demo account", "unknown");
    return {
      externalId: fixture.externalId,
      displayName: fixture.displayName,
      handle: fixture.handle,
      avatarUrl: svgAvatar(fixture.displayName),
      scopes: ["read", "write"],
      accessToken: "demo-token",
      metadata: { platform: fixture.platform },
    };
  },

  async refreshAccessToken(): Promise<void> {
    // Demo tokens never expire.
  },

  async revokeConnection(): Promise<void> {
    // Nothing to revoke externally.
  },

  async getProfile(accountId: string): Promise<SocialProfile> {
    return demoProfile(await resolveFixture(accountId));
  },

  async getFeed(accountId: string, options: FeedOptions): Promise<FeedResult> {
    const fixture = await resolveFixture(accountId);
    const all = demoPosts(fixture, new Date());
    const offset = options.cursor ? parseInt(options.cursor, 10) || 0 : 0;
    const limit = options.limit ?? 20;
    const posts = all.slice(offset, offset + limit);
    return {
      posts,
      nextCursor: offset + limit < all.length ? String(offset + limit) : undefined,
    };
  },

  async getNotifications(accountId: string): Promise<NormalizedNotification[]> {
    return demoNotifications(await resolveFixture(accountId), new Date());
  },

  async getMessages(accountId: string, _options: MessageOptions): Promise<MessageResult> {
    const conversations = demoConversations(await resolveFixture(accountId), new Date());
    return { conversations };
  },

  async getAnalytics(accountId: string, range: DateRange): Promise<AnalyticsResult> {
    return demoAnalytics(await resolveFixture(accountId), range.from, range.to);
  },

  async createPost(accountId: string, post: CreatePostRequest): Promise<PostResult> {
    const fixture = await resolveFixture(accountId);
    // Simulated publish: nothing leaves the app.
    return {
      externalId: `${fixture.externalId}-created-${post.text.length}-${Date.now()}`,
      permalink: `https://example.com/${fixture.platform}/${fixture.handle}`,
    };
  },
};
