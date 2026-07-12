"use client";

import { ExternalLink, Heart, MessageCircle, Repeat2, Bookmark, Eye } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type { WidgetDto } from "@/lib/client/types";
import { useFeedData } from "@/hooks/use-widget-data";
import { formatCompactNumber, formatRelativeTime, cn } from "@/lib/utils";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { WidgetEmpty, WidgetError, WidgetLoading } from "@/components/widgets/widget-states";
import { widgetAccountIds, densityClasses } from "@/components/widgets/widget-utils";

export function FeedWidget({ widget }: { widget: WidgetDto }) {
  const accountIds = widgetAccountIds(widget);
  const keyword = typeof widget.config.keyword === "string" ? widget.config.keyword : undefined;
  const types = Array.isArray(widget.config.types) ? (widget.config.types as string[]) : undefined;
  const query = useFeedData({
    accountIds,
    keyword,
    types,
    refreshIntervalSec: widget.refreshIntervalSec,
  });
  const queryClient = useQueryClient();
  const saveMutation = useMutation({
    mutationFn: (postId: string) => api(`/api/social/posts/${postId}/save`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["feed"] }),
  });
  const d = densityClasses(widget.density);

  if (accountIds.length === 0) {
    return (
      <WidgetEmpty
        title="No account selected"
        hint="Open widget settings and choose one or more accounts."
      />
    );
  }
  if (query.isPending) return <WidgetLoading />;
  if (query.isError) return <WidgetError message={query.error.message} onRetry={() => query.refetch()} />;
  if (query.data.posts.length === 0) {
    return <WidgetEmpty title="No posts yet" hint="Posts will appear after the next sync." />;
  }

  return (
    <ul className="divide-y overflow-y-auto px-3" role="list">
      {query.data.posts.map((post) => (
        <li key={post.id} className={cn("flex", d.item)}>
          {post.authorAvatarUrl ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <img src={post.authorAvatarUrl} alt="" className={cn("shrink-0 rounded-full", d.avatar)} />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <ProviderBadge providerId={post.account.providerId} metadata={post.account.metadata} className="h-4 w-4 text-[8px]" />
              <span className={cn("truncate font-medium", d.text)}>{post.authorName}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatRelativeTime(post.publishedAt)}
              </span>
            </div>
            {post.text ? (
              <p className={cn("mt-0.5 whitespace-pre-line break-words text-muted-foreground", d.text, widget.density === "COMPACT" ? "line-clamp-2" : "line-clamp-4")}>
                {post.text}
              </p>
            ) : null}
            {d.showMeta && post.mediaUrls.length > 0 ? (
              <img
                src={post.mediaUrls[0]}
                alt=""
                className="mt-2 max-h-36 w-full rounded-md object-cover"
                loading="lazy"
              />
            ) : null}
            {d.showMeta ? (
              <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-3 w-3" aria-hidden /> {formatCompactNumber(post.likeCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="h-3 w-3" aria-hidden /> {formatCompactNumber(post.commentCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Repeat2 className="h-3 w-3" aria-hidden /> {formatCompactNumber(post.shareCount)}
                </span>
                {post.viewCount != null ? (
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3 w-3" aria-hidden /> {formatCompactNumber(post.viewCount)}
                  </span>
                ) : null}
                <span className="flex-1" />
                <button
                  onClick={() => saveMutation.mutate(post.id)}
                  className={cn("hover:text-foreground", post.isSaved && "text-primary")}
                  aria-label={post.isSaved ? "Remove from saved" : "Save post"}
                  aria-pressed={post.isSaved}
                >
                  <Bookmark className={cn("h-3.5 w-3.5", post.isSaved && "fill-current")} />
                </button>
                {post.permalink ? (
                  <a
                    href={post.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-foreground"
                    aria-label="Open original post"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
