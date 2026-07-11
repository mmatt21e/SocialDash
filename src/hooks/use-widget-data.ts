"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type {
  ConversationDto,
  FeedPostDto,
  MetricSeriesDto,
  NotificationDto,
  ScheduledPostDto,
  SyncMetaDto,
} from "@/lib/client/types";

// Widget data hooks. Query keys are derived from account ids + filters, so
// two widgets showing the same account/filters share one cache entry and one
// request — server-side the normalized store already dedupes provider calls.

export function useFeedData(opts: {
  accountIds: string[];
  keyword?: string;
  types?: string[];
  refreshIntervalSec: number;
  enabled?: boolean;
}) {
  const params = new URLSearchParams({ accountIds: opts.accountIds.join(",") });
  if (opts.keyword) params.set("keyword", opts.keyword);
  if (opts.types?.length) params.set("types", opts.types.join(","));
  return useQuery({
    queryKey: ["feed", [...opts.accountIds].sort(), opts.keyword ?? "", opts.types ?? []],
    queryFn: () =>
      api<{ posts: FeedPostDto[]; nextCursor: string | null; sync: Record<string, SyncMetaDto> }>(
        `/api/social/feed?${params}`,
      ),
    enabled: (opts.enabled ?? true) && opts.accountIds.length > 0,
    refetchInterval: opts.refreshIntervalSec * 1000,
  });
}

export function useNotificationsData(opts: {
  accountIds: string[];
  kinds?: string[];
  unreadOnly?: boolean;
  refreshIntervalSec: number;
  enabled?: boolean;
}) {
  const params = new URLSearchParams({ accountIds: opts.accountIds.join(",") });
  if (opts.kinds?.length) params.set("kinds", opts.kinds.join(","));
  if (opts.unreadOnly) params.set("unreadOnly", "true");
  return useQuery({
    queryKey: [
      "notifications",
      [...opts.accountIds].sort(),
      opts.kinds ?? [],
      opts.unreadOnly ?? false,
    ],
    queryFn: () =>
      api<{ notifications: NotificationDto[]; sync: Record<string, SyncMetaDto> }>(
        `/api/social/notifications?${params}`,
      ),
    enabled: (opts.enabled ?? true) && opts.accountIds.length > 0,
    refetchInterval: opts.refreshIntervalSec * 1000,
  });
}

export function useAnalyticsData(opts: {
  accountIds: string[];
  metrics: string[];
  days: number;
  refreshIntervalSec: number;
  enabled?: boolean;
}) {
  const params = new URLSearchParams({
    accountIds: opts.accountIds.join(","),
    metrics: opts.metrics.join(","),
    days: String(opts.days),
  });
  return useQuery({
    queryKey: ["analytics", [...opts.accountIds].sort(), [...opts.metrics].sort(), opts.days],
    queryFn: () =>
      api<{ series: MetricSeriesDto[]; sync: Record<string, SyncMetaDto> }>(
        `/api/social/analytics?${params}`,
      ),
    enabled: (opts.enabled ?? true) && opts.accountIds.length > 0 && opts.metrics.length > 0,
    refetchInterval: opts.refreshIntervalSec * 1000,
  });
}

export function useInboxData(opts: {
  accountIds: string[];
  unreadOnly?: boolean;
  refreshIntervalSec: number;
  enabled?: boolean;
}) {
  const params = new URLSearchParams({ accountIds: opts.accountIds.join(",") });
  if (opts.unreadOnly) params.set("unreadOnly", "true");
  return useQuery({
    queryKey: ["inbox", [...opts.accountIds].sort(), opts.unreadOnly ?? false],
    queryFn: () =>
      api<{ conversations: ConversationDto[]; sync: Record<string, SyncMetaDto> }>(
        `/api/social/inbox?${params}`,
      ),
    enabled: (opts.enabled ?? true) && opts.accountIds.length > 0,
    refetchInterval: opts.refreshIntervalSec * 1000,
  });
}

export function useScheduledData(opts: { refreshIntervalSec: number; enabled?: boolean }) {
  return useQuery({
    queryKey: ["scheduled"],
    queryFn: () => api<{ posts: ScheduledPostDto[] }>(`/api/social/scheduled`),
    enabled: opts.enabled ?? true,
    refetchInterval: opts.refreshIntervalSec * 1000,
  });
}

export function useAccounts() {
  return useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<{ accounts: import("@/lib/client/types").ConnectedAccountDto[] }>("/api/accounts"),
  });
}
