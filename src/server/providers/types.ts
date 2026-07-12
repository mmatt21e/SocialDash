// Provider adapter contract. Every social platform integration implements
// SocialProvider; provider-specific API responses are converted into these
// normalized models before anything reaches services or the frontend.

export interface SocialProfile {
  externalId: string;
  displayName: string;
  handle?: string;
  bio?: string;
  avatarUrl?: string;
  profileUrl?: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
  raw?: unknown;
}

export type NormalizedPostType = "TEXT" | "IMAGE" | "VIDEO" | "LINK" | "POLL" | "STORY" | "SHORT";

export interface NormalizedPost {
  externalId: string;
  type: NormalizedPostType;
  authorName: string;
  authorHandle?: string;
  authorAvatarUrl?: string;
  text?: string;
  mediaUrls: string[];
  linkUrl?: string;
  permalink?: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewCount?: number;
  publishedAt: Date;
  raw?: unknown;
}

export interface FeedOptions {
  limit?: number;
  /** Provider-specific pagination cursor from a previous FeedResult. */
  cursor?: string;
  since?: Date;
}

export interface FeedResult {
  posts: NormalizedPost[];
  nextCursor?: string;
}

export type NormalizedNotificationKind =
  | "MENTION"
  | "REPLY"
  | "COMMENT"
  | "REACTION"
  | "FOLLOW"
  | "REPOST"
  | "DIRECT_MESSAGE"
  | "OTHER";

export interface NormalizedNotification {
  externalId: string;
  kind: NormalizedNotificationKind;
  actorName: string;
  actorHandle?: string;
  actorAvatarUrl?: string;
  text?: string;
  targetPermalink?: string;
  priority: number; // 0 = normal, 1 = high
  occurredAt: Date;
  raw?: unknown;
}

export interface MessageOptions {
  limit?: number;
  cursor?: string;
}

export interface NormalizedConversation {
  externalId: string;
  participantName: string;
  participantHandle?: string;
  participantAvatar?: string;
  lastMessageAt: Date;
  unreadCount: number;
  messages: NormalizedMessage[];
}

export interface NormalizedMessage {
  externalId: string;
  senderName: string;
  isInbound: boolean;
  text: string;
  sentAt: Date;
}

export interface MessageResult {
  conversations: NormalizedConversation[];
  nextCursor?: string;
}

export interface DateRange {
  from: Date;
  to: Date;
}

export interface MetricSeries {
  metric: string; // followers | impressions | reach | engagement | likes | ...
  points: Array<{ date: string; value: number }>; // date = YYYY-MM-DD
}

export interface AnalyticsResult {
  series: MetricSeries[];
}

export interface CreatePostRequest {
  text: string;
  mediaUrls?: string[];
  linkUrl?: string;
  scheduledFor?: Date;
}

export interface PostResult {
  externalId: string;
  permalink?: string;
}

export interface ConnectedAccountResult {
  externalId: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
  scopes: string[];
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  metadata?: Record<string, unknown>;
}

/**
 * Contract implemented by every platform adapter.
 *
 * accountId always refers to our internal ConnectedAccount id; adapters
 * resolve credentials server-side through the credential store and must never
 * expose tokens in return values other than exchangeAuthorizationCode
 * (whose result is immediately encrypted by the account service).
 */
export interface SocialProvider {
  providerId: string;
  displayName: string;

  getAuthorizationUrl(userId: string, state: string): Promise<string>;
  exchangeAuthorizationCode(code: string): Promise<ConnectedAccountResult>;
  refreshAccessToken(accountId: string): Promise<void>;
  revokeConnection(accountId: string): Promise<void>;

  getProfile(accountId: string): Promise<SocialProfile>;
  getFeed(accountId: string, options: FeedOptions): Promise<FeedResult>;
  getNotifications(accountId: string): Promise<NormalizedNotification[]>;
  getMessages?(accountId: string, options: MessageOptions): Promise<MessageResult>;
  getAnalytics?(accountId: string, range: DateRange): Promise<AnalyticsResult>;
  createPost?(accountId: string, post: CreatePostRequest): Promise<PostResult>;
}

/** Raised by adapters for provider-side failures the sync layer understands. */
export class ProviderError extends Error {
  constructor(
    message: string,
    public kind:
      | "auth_expired"
      | "auth_revoked"
      | "rate_limited"
      | "unavailable"
      | "not_supported"
      | "unknown" = "unknown",
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
