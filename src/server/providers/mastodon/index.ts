import { prisma } from "@/lib/prisma";
import {
  ProviderError,
  type ConnectedAccountResult,
  type CreatePostRequest,
  type FeedOptions,
  type FeedResult,
  type NormalizedNotification,
  type NormalizedNotificationKind,
  type NormalizedPost,
  type PostResult,
  type SocialProfile,
  type SocialProvider,
} from "@/server/providers/types";
import { getAccessToken } from "@/server/providers/credentials";

// Mastodon adapter. Uses the documented Mastodon REST API
// (https://docs.joinmastodon.org/api/) with a manually registered app.
// Requires MASTODON_INSTANCE_URL, MASTODON_CLIENT_ID, MASTODON_CLIENT_SECRET.
//
// NOTE: implemented against the documented API but not yet exercised against
// a live instance from this codebase — see PROVIDER_INTEGRATIONS.md.

const SCOPES = "read write:statuses";

function instanceUrl(): string {
  const url = process.env.MASTODON_INSTANCE_URL;
  if (!url) throw new ProviderError("Mastodon is not configured", "not_supported");
  return url.replace(/\/$/, "");
}

function redirectUri(): string {
  return `${process.env.APP_URL ?? "http://localhost:3000"}/api/connect/mastodon/callback`;
}

async function mastodonFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${instanceUrl()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...init?.headers },
  });
  if (res.status === 401 || res.status === 403) {
    throw new ProviderError("Mastodon authorization rejected", "auth_revoked");
  }
  if (res.status === 429) {
    const reset = res.headers.get("X-RateLimit-Reset");
    const retryAfter = reset ? Math.max(1, (new Date(reset).getTime() - Date.now()) / 1000) : 60;
    throw new ProviderError("Mastodon rate limit reached", "rate_limited", retryAfter);
  }
  if (!res.ok) {
    throw new ProviderError(`Mastodon API error (${res.status})`, res.status >= 500 ? "unavailable" : "unknown");
  }
  return (await res.json()) as T;
}

interface MastodonAccount {
  id: string;
  username: string;
  acct: string;
  display_name: string;
  note: string;
  avatar: string;
  url: string;
  followers_count: number;
  following_count: number;
  statuses_count: number;
}

interface MastodonStatus {
  id: string;
  content: string; // HTML
  url: string | null;
  created_at: string;
  favourites_count: number;
  reblogs_count: number;
  replies_count: number;
  media_attachments: Array<{ type: string; url: string; preview_url: string }>;
  account: MastodonAccount;
  reblog: MastodonStatus | null;
}

interface MastodonNotification {
  id: string;
  type: string;
  created_at: string;
  account: MastodonAccount;
  status?: MastodonStatus | null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

function normalizeStatus(status: MastodonStatus): NormalizedPost {
  const source = status.reblog ?? status;
  const media = source.media_attachments.map((m) => m.url ?? m.preview_url);
  const hasVideo = source.media_attachments.some((m) => m.type === "video" || m.type === "gifv");
  return {
    externalId: status.id,
    type: hasVideo ? "VIDEO" : media.length > 0 ? "IMAGE" : "TEXT",
    authorName: source.account.display_name || source.account.username,
    authorHandle: source.account.acct,
    authorAvatarUrl: source.account.avatar,
    text: stripHtml(source.content),
    mediaUrls: media,
    permalink: source.url ?? undefined,
    likeCount: source.favourites_count,
    commentCount: source.replies_count,
    shareCount: source.reblogs_count,
    publishedAt: new Date(status.created_at),
    raw: { id: status.id, reblog: Boolean(status.reblog) },
  };
}

const NOTIFICATION_KIND_MAP: Record<string, NormalizedNotificationKind> = {
  mention: "MENTION",
  reblog: "REPOST",
  favourite: "REACTION",
  follow: "FOLLOW",
  poll: "OTHER",
  status: "OTHER",
  update: "OTHER",
};

export const mastodonProvider: SocialProvider = {
  providerId: "mastodon",
  displayName: "Mastodon",

  async getAuthorizationUrl(_userId: string, state: string): Promise<string> {
    const clientId = process.env.MASTODON_CLIENT_ID;
    if (!clientId) throw new ProviderError("Mastodon is not configured", "not_supported");
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri(),
      response_type: "code",
      scope: SCOPES,
      state,
    });
    return `${instanceUrl()}/oauth/authorize?${params}`;
  },

  async exchangeAuthorizationCode(code: string): Promise<ConnectedAccountResult> {
    const clientId = process.env.MASTODON_CLIENT_ID;
    const clientSecret = process.env.MASTODON_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new ProviderError("Mastodon is not configured", "not_supported");
    }
    const res = await fetch(`${instanceUrl()}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri(),
        scope: SCOPES,
      }),
    });
    if (!res.ok) throw new ProviderError(`Token exchange failed (${res.status})`, "unknown");
    const tokens = (await res.json()) as { access_token: string; scope: string };

    const me = await mastodonFetch<MastodonAccount>(
      "/api/v1/accounts/verify_credentials",
      tokens.access_token,
    );
    return {
      externalId: me.id,
      displayName: me.display_name || me.username,
      handle: me.acct,
      avatarUrl: me.avatar,
      scopes: tokens.scope.split(" "),
      // Mastodon user tokens do not expire.
      accessToken: tokens.access_token,
      metadata: { instance: instanceUrl(), profileUrl: me.url },
    };
  },

  async refreshAccessToken(): Promise<void> {
    // Mastodon access tokens are long-lived and have no refresh flow.
  },

  async revokeConnection(accountId: string): Promise<void> {
    const clientId = process.env.MASTODON_CLIENT_ID;
    const clientSecret = process.env.MASTODON_CLIENT_SECRET;
    if (!clientId || !clientSecret) return;
    try {
      const token = await getAccessToken(accountId);
      await fetch(`${instanceUrl()}/oauth/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, token }),
      });
    } catch {
      // Best effort — local credential removal still proceeds.
    }
  },

  async getProfile(accountId: string): Promise<SocialProfile> {
    const token = await getAccessToken(accountId);
    const me = await mastodonFetch<MastodonAccount>("/api/v1/accounts/verify_credentials", token);
    return {
      externalId: me.id,
      displayName: me.display_name || me.username,
      handle: me.acct,
      bio: stripHtml(me.note),
      avatarUrl: me.avatar,
      profileUrl: me.url,
      followerCount: me.followers_count,
      followingCount: me.following_count,
      postCount: me.statuses_count,
    };
  },

  async getFeed(accountId: string, options: FeedOptions): Promise<FeedResult> {
    const token = await getAccessToken(accountId);
    const account = await prisma.connectedAccount.findUniqueOrThrow({ where: { id: accountId } });
    const params = new URLSearchParams({ limit: String(options.limit ?? 20) });
    if (options.cursor) params.set("max_id", options.cursor);
    const statuses = await mastodonFetch<MastodonStatus[]>(
      `/api/v1/accounts/${account.externalId}/statuses?${params}`,
      token,
    );
    const posts = statuses.map(normalizeStatus);
    const last = statuses[statuses.length - 1];
    return { posts, nextCursor: statuses.length > 0 ? last!.id : undefined };
  },

  async getNotifications(accountId: string): Promise<NormalizedNotification[]> {
    const token = await getAccessToken(accountId);
    const items = await mastodonFetch<MastodonNotification[]>(
      "/api/v1/notifications?limit=30",
      token,
    );
    return items.map((n) => ({
      externalId: n.id,
      kind: NOTIFICATION_KIND_MAP[n.type] ?? "OTHER",
      actorName: n.account.display_name || n.account.username,
      actorHandle: n.account.acct,
      actorAvatarUrl: n.account.avatar,
      text: n.status ? stripHtml(n.status.content).slice(0, 200) : undefined,
      targetPermalink: n.status?.url ?? undefined,
      priority: n.type === "mention" ? 1 : 0,
      occurredAt: new Date(n.created_at),
    }));
  },

  async createPost(accountId: string, post: CreatePostRequest): Promise<PostResult> {
    const token = await getAccessToken(accountId);
    const created = await mastodonFetch<MastodonStatus>("/api/v1/statuses", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: post.text }),
    });
    return { externalId: created.id, permalink: created.url ?? undefined };
  },
};
