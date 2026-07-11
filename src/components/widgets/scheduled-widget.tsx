"use client";

import { useState } from "react";
import { CalendarDays, List } from "lucide-react";
import type { ScheduledPostDto, WidgetDto } from "@/lib/client/types";
import { useScheduledData } from "@/hooks/use-widget-data";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { WidgetEmpty, WidgetError, WidgetLoading } from "@/components/widgets/widget-states";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "success" | "warning"> = {
  DRAFT: "secondary",
  PENDING_APPROVAL: "warning",
  SCHEDULED: "default",
  PUBLISHED: "success",
  FAILED: "destructive",
};

export function ScheduledWidget({ widget }: { widget: WidgetDto }) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const query = useScheduledData({ refreshIntervalSec: widget.refreshIntervalSec });

  if (query.isPending) return <WidgetLoading />;
  if (query.isError) return <WidgetError message={query.error.message} onRetry={() => query.refetch()} />;
  if (query.data.posts.length === 0) {
    return (
      <WidgetEmpty
        title="Nothing scheduled"
        hint="Scheduled and draft posts across platforms appear here."
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        <Button
          variant={view === "list" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setView("list")}
          aria-pressed={view === "list"}
        >
          <List /> List
        </Button>
        <Button
          variant={view === "calendar" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setView("calendar")}
          aria-pressed={view === "calendar"}
        >
          <CalendarDays /> Week
        </Button>
      </div>
      {view === "list" ? <ListView posts={query.data.posts} /> : <WeekView posts={query.data.posts} />}
    </div>
  );
}

function ListView({ posts }: { posts: ScheduledPostDto[] }) {
  return (
    <ul className="flex-1 divide-y overflow-y-auto px-3" role="list">
      {posts.map((post) => (
        <li key={post.id} className="py-2">
          <div className="flex items-center gap-2">
            <Badge variant={STATUS_VARIANT[post.status] ?? "secondary"}>
              {post.status.toLowerCase().replace("_", " ")}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {post.scheduledFor ? new Date(post.scheduledFor).toLocaleString() : "unscheduled"}
            </span>
            <span className="ml-auto flex gap-1">
              {post.targets.map((t) => (
                <ProviderBadge
                  key={t.id}
                  providerId={t.connectedAccount.providerId}
                  metadata={t.connectedAccount.metadata}
                  className="h-4 w-4 text-[8px]"
                />
              ))}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-sm">{post.content.text}</p>
          {post.failureReason ? (
            <p className="mt-0.5 text-xs text-destructive">{post.failureReason}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function WeekView({ posts }: { posts: ScheduledPostDto[] }) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 24 * 3600 * 1000));
  return (
    <div className="grid flex-1 grid-cols-7 gap-px overflow-y-auto bg-border p-px">
      {days.map((day) => {
        const dayPosts = posts.filter((p) => {
          if (!p.scheduledFor) return false;
          const d = new Date(p.scheduledFor);
          return d.toDateString() === day.toDateString();
        });
        const isToday = day.toDateString() === new Date().toDateString();
        return (
          <div key={day.toISOString()} className="min-h-24 bg-card p-1">
            <p className={cn("text-center text-xs", isToday ? "font-bold text-primary" : "text-muted-foreground")}>
              {day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}
            </p>
            <div className="mt-1 space-y-1">
              {dayPosts.map((p) => (
                <div
                  key={p.id}
                  className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] leading-tight"
                  title={p.content.text}
                >
                  {p.content.text}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
