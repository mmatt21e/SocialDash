"use client";

import type { WidgetDto } from "@/lib/client/types";
import { FeedWidget } from "@/components/widgets/feed-widget";
import { NotificationsWidget } from "@/components/widgets/notifications-widget";
import { AnalyticsWidget } from "@/components/widgets/analytics-widget";
import { InboxWidget } from "@/components/widgets/inbox-widget";
import { ScheduledWidget } from "@/components/widgets/scheduled-widget";
import { PlaceholderWidget } from "@/components/widgets/placeholder-widget";

// Adding a widget type = create its component, map it here, and (optionally)
// give it defaults in the widget library + service DEFAULT_SIZES.
export function WidgetRenderer({ widget }: { widget: WidgetDto }) {
  switch (widget.type) {
    case "feed":
      return <FeedWidget widget={widget} />;
    case "notifications":
      return <NotificationsWidget widget={widget} />;
    case "analytics":
      return <AnalyticsWidget widget={widget} />;
    case "inbox":
      return <InboxWidget widget={widget} />;
    case "scheduled":
      return <ScheduledWidget widget={widget} />;
    default:
      return <PlaceholderWidget widget={widget} />;
  }
}
