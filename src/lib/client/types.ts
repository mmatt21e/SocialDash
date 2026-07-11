import type { WidgetLayouts, WidgetType } from "@/lib/schemas";

// DTOs as returned by the API routes (dates serialized to strings).

export interface AccountRef {
  id: string;
  providerId: string;
  displayName: string;
  handle?: string | null;
  avatarUrl?: string | null;
  status: string;
  isDemo: boolean;
  lastSyncAt?: string | null;
  metadata?: { platform?: string } | null;
}

export interface ConnectedAccountDto extends AccountRef {
  externalId: string;
  scopes: string[];
  lastSyncError?: string | null;
  createdAt: string;
  profile?: {
    followerCount: number;
    followingCount: number;
    postCount: number;
    profileUrl?: string | null;
  } | null;
  credential?: { expiresAt?: string | null; scope?: string | null } | null;
}

export interface WidgetDto {
  id: string;
  dashboardId: string;
  type: WidgetType;
  title: string;
  providerId?: string | null;
  connectedAccountId?: string | null;
  connectedAccount?: AccountRef | null;
  layouts: WidgetLayouts;
  minW: number;
  minH: number;
  isMinimized: boolean;
  isLocked: boolean;
  density: "COMPACT" | "COMFORTABLE" | "DETAILED";
  refreshIntervalSec: number;
  config: Record<string, unknown>;
  updatedAt: string;
}

export interface DashboardDto {
  id: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  sortOrder: number;
  templateKey?: string | null;
  widgets: WidgetDto[];
}

export interface DashboardListItem {
  id: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  sortOrder: number;
  updatedAt: string;
  _count: { widgets: number };
}

export interface SyncMetaDto {
  lastSyncAt: string | null;
  isStale: boolean;
  syncError: string | null;
  status: string;
}

export interface FeedPostDto {
  id: string;
  type: string;
  authorName: string;
  authorHandle?: string | null;
  authorAvatarUrl?: string | null;
  text?: string | null;
  mediaUrls: string[];
  linkUrl?: string | null;
  permalink?: string | null;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewCount?: number | null;
  publishedAt: string;
  isSaved: boolean;
  account: { id: string; providerId: string; displayName: string; handle?: string | null; metadata?: { platform?: string } | null };
}

export interface NotificationDto {
  id: string;
  kind: string;
  actorName: string;
  actorHandle?: string | null;
  actorAvatarUrl?: string | null;
  text?: string | null;
  targetPermalink?: string | null;
  isRead: boolean;
  priority: number;
  occurredAt: string;
  account: { id: string; providerId: string; displayName: string; metadata?: { platform?: string } | null };
}

export interface MetricSeriesDto {
  metric: string;
  points: Array<{ date: string; value: number }>;
}

export interface ConversationDto {
  id: string;
  participantName: string;
  participantHandle?: string | null;
  participantAvatar?: string | null;
  status: string;
  unreadCount: number;
  lastMessageAt: string;
  messages: Array<{
    id: string;
    senderName: string;
    isInbound: boolean;
    text: string;
    sentAt: string;
  }>;
  connectedAccount: { id: string; providerId: string; displayName: string; metadata?: { platform?: string } | null };
}

export interface ScheduledPostDto {
  id: string;
  content: { text?: string };
  status: string;
  scheduledFor?: string | null;
  publishedAt?: string | null;
  failureReason?: string | null;
  approval?: { status: string } | null;
  targets: Array<{
    id: string;
    connectedAccount: { id: string; providerId: string; displayName: string; metadata?: { platform?: string } | null };
  }>;
}
