"use client";

import { AtSign, Heart, MessageCircle, Repeat2, UserPlus, Bell, Check } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type { WidgetDto } from "@/lib/client/types";
import { useNotificationsData } from "@/hooks/use-widget-data";
import { formatRelativeTime, cn } from "@/lib/utils";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { WidgetEmpty, WidgetError, WidgetLoading } from "@/components/widgets/widget-states";
import { widgetAccountIds, densityClasses } from "@/components/widgets/widget-utils";
import { Badge } from "@/components/ui/badge";

const KIND_ICONS: Record<string, typeof Bell> = {
  MENTION: AtSign,
  REPLY: MessageCircle,
  COMMENT: MessageCircle,
  REACTION: Heart,
  FOLLOW: UserPlus,
  REPOST: Repeat2,
};

export function NotificationsWidget({ widget }: { widget: WidgetDto }) {
  const accountIds = widgetAccountIds(widget);
  const kinds = Array.isArray(widget.config.kinds) ? (widget.config.kinds as string[]) : undefined;
  const unreadOnly = widget.config.unreadOnly === true;
  const query = useNotificationsData({
    accountIds,
    kinds,
    unreadOnly,
    refreshIntervalSec: widget.refreshIntervalSec,
  });
  const queryClient = useQueryClient();
  const markRead = useMutation({
    mutationFn: (ids: string[]) =>
      api("/api/social/notifications", { method: "POST", body: JSON.stringify({ ids }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const d = densityClasses(widget.density);

  if (accountIds.length === 0) {
    return <WidgetEmpty title="No account selected" hint="Choose accounts in widget settings." />;
  }
  if (query.isPending) return <WidgetLoading />;
  if (query.isError) return <WidgetError message={query.error.message} onRetry={() => query.refetch()} />;
  if (query.data.notifications.length === 0) {
    return <WidgetEmpty title="All caught up" hint="No notifications match the current filters." />;
  }

  return (
    <ul className="divide-y overflow-y-auto px-3" role="list">
      {query.data.notifications.map((n) => {
        const Icon = KIND_ICONS[n.kind] ?? Bell;
        return (
          <li key={n.id} className={cn("flex items-start", d.item, !n.isRead && "bg-primary/5")}>
            <div className="relative shrink-0">
              {n.actorAvatarUrl ? (
                <img src={n.actorAvatarUrl} alt="" className={cn("rounded-full", d.avatar)} />
              ) : (
                <div className={cn("flex items-center justify-center rounded-full bg-muted", d.avatar)}>
                  <Icon className="h-4 w-4" aria-hidden />
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5">
                <Icon className="h-3 w-3 text-muted-foreground" aria-hidden />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <ProviderBadge providerId={n.account.providerId} metadata={n.account.metadata} className="h-4 w-4 text-[8px]" />
                <span className={cn("truncate font-medium", d.text)}>{n.actorName}</span>
                {n.priority > 0 ? <Badge variant="warning">priority</Badge> : null}
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {formatRelativeTime(n.occurredAt)}
                </span>
              </div>
              {n.text ? (
                <p className={cn("mt-0.5 line-clamp-2 break-words text-muted-foreground", d.text)}>{n.text}</p>
              ) : null}
            </div>
            {!n.isRead ? (
              <button
                onClick={() => markRead.mutate([n.id])}
                className="mt-1 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Mark as read"
              >
                <Check className="h-4 w-4" />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
