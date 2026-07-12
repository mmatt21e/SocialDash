"use client";

import { useState } from "react";
import { CheckCircle2, ChevronLeft, Clock } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import type { ConversationDto, WidgetDto } from "@/lib/client/types";
import { useInboxData } from "@/hooks/use-widget-data";
import { formatRelativeTime, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { WidgetEmpty, WidgetError, WidgetLoading } from "@/components/widgets/widget-states";
import { widgetAccountIds } from "@/components/widgets/widget-utils";

export function InboxWidget({ widget }: { widget: WidgetDto }) {
  const accountIds = widgetAccountIds(widget);
  const [selected, setSelected] = useState<string | null>(null);
  const query = useInboxData({
    accountIds,
    unreadOnly: widget.config.unreadOnly === true,
    refreshIntervalSec: widget.refreshIntervalSec,
  });
  const queryClient = useQueryClient();
  const updateStatus = useMutation({
    mutationFn: (input: { conversationId: string; status: string }) =>
      api("/api/social/inbox", { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox"] }),
  });

  if (accountIds.length === 0) {
    return <WidgetEmpty title="No account selected" hint="Choose accounts in widget settings." />;
  }
  if (query.isPending) return <WidgetLoading />;
  if (query.isError) return <WidgetError message={query.error.message} onRetry={() => query.refetch()} />;

  const conversations = query.data.conversations;
  if (conversations.length === 0) {
    return <WidgetEmpty title="Inbox zero" hint="No conversations from the selected accounts." />;
  }

  const active = conversations.find((c) => c.id === selected);
  if (active) {
    return (
      <ConversationView
        conversation={active}
        onBack={() => setSelected(null)}
        onResolve={() => updateStatus.mutate({ conversationId: active.id, status: "RESOLVED" })}
      />
    );
  }

  return (
    <ul className="divide-y overflow-y-auto px-3" role="list">
      {conversations.map((c) => (
        <li key={c.id}>
          <button
            className="flex w-full items-start gap-3 py-2 text-left hover:bg-accent/50"
            onClick={() => setSelected(c.id)}
          >
            {c.participantAvatar ? (
              <img src={c.participantAvatar} alt="" className="h-8 w-8 shrink-0 rounded-full" />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <ProviderBadge
                  providerId={c.connectedAccount.providerId}
                  metadata={c.connectedAccount.metadata}
                  className="h-4 w-4 text-[8px]"
                />
                <span className="truncate text-sm font-medium">{c.participantName}</span>
                {c.status === "RESOLVED" ? <Badge variant="success">resolved</Badge> : null}
                {c.unreadCount > 0 ? <Badge>{c.unreadCount}</Badge> : null}
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {formatRelativeTime(c.lastMessageAt)}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
                {c.messages[c.messages.length - 1]?.text}
              </p>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ConversationView({
  conversation,
  onBack,
  onResolve,
}: {
  conversation: ConversationDto;
  onBack: () => void;
  onResolve: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Button variant="ghost" size="iconSm" onClick={onBack} aria-label="Back to conversation list">
          <ChevronLeft />
        </Button>
        <span className="truncate text-sm font-medium">{conversation.participantName}</span>
        <span className="flex-1" />
        {conversation.status !== "RESOLVED" ? (
          <Button variant="outline" size="sm" onClick={onResolve}>
            <CheckCircle2 /> Resolve
          </Button>
        ) : (
          <Badge variant="success">resolved</Badge>
        )}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {conversation.messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              "max-w-[85%] rounded-lg px-3 py-2 text-sm",
              m.isInbound ? "bg-muted" : "ml-auto bg-primary text-primary-foreground",
            )}
          >
            <p className="whitespace-pre-line break-words">{m.text}</p>
            <p className={cn("mt-1 flex items-center gap-1 text-[10px] opacity-70")}>
              <Clock className="h-2.5 w-2.5" aria-hidden />
              {formatRelativeTime(m.sentAt)}
            </p>
          </div>
        ))}
      </div>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        Replying requires provider messaging permissions — available for supported platforms in a
        later phase.
      </p>
    </div>
  );
}
