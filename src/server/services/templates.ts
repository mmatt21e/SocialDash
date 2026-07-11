import type { WidgetLayouts, WidgetType, LayoutItem } from "@/lib/schemas";

// Built-in dashboard templates. A template is just a named list of widget
// blueprints; creation goes through the normal widget pipeline.

export interface WidgetBlueprint {
  type: WidgetType;
  title: string;
  desktop: LayoutItem;
  minW?: number;
  minH?: number;
  config?: Record<string, unknown>;
}

export interface DashboardTemplate {
  key: string;
  name: string;
  description: string;
  widgets: WidgetBlueprint[];
}

/** Derives tablet/mobile placements from the desktop layout: tablet scales
 * columns 12->8, mobile stacks everything full-width in reading order. */
export function deriveLayouts(blueprint: WidgetBlueprint, index: number): WidgetLayouts {
  const d = blueprint.desktop;
  const tabletW = Math.max(blueprint.minW ?? 2, Math.min(8, Math.round((d.w * 8) / 12)));
  return {
    desktop: d,
    tablet: { x: Math.min(Math.round((d.x * 8) / 12), 8 - tabletW), y: d.y, w: tabletW, h: d.h },
    mobile: { x: 0, y: index * d.h, w: 4, h: d.h },
  };
}

export const DASHBOARD_TEMPLATES: DashboardTemplate[] = [
  {
    key: "overview",
    name: "Social Media Overview",
    description: "Feeds, notifications and headline analytics across accounts",
    widgets: [
      { type: "analytics", title: "Audience Growth", desktop: { x: 0, y: 0, w: 8, h: 5 }, config: { metrics: ["followers"], days: 30 } },
      { type: "notifications", title: "Notifications", desktop: { x: 8, y: 0, w: 4, h: 5 } },
      { type: "feed", title: "Latest Posts", desktop: { x: 0, y: 5, w: 6, h: 7 } },
      { type: "inbox", title: "Unified Inbox", desktop: { x: 6, y: 5, w: 6, h: 7 } },
    ],
  },
  {
    key: "creator",
    name: "Content Creator",
    description: "Publishing pipeline, engagement and post performance",
    widgets: [
      { type: "composer", title: "Compose", desktop: { x: 0, y: 0, w: 5, h: 7 } },
      { type: "scheduled", title: "Content Calendar", desktop: { x: 5, y: 0, w: 7, h: 7 } },
      { type: "feed", title: "Recent Posts", desktop: { x: 0, y: 7, w: 6, h: 6 } },
      { type: "analytics", title: "Engagement", desktop: { x: 6, y: 7, w: 6, h: 6 }, config: { metrics: ["engagement", "likes"], days: 30 } },
    ],
  },
  {
    key: "support",
    name: "Customer Support",
    description: "Unified inbox, mentions and response workload",
    widgets: [
      { type: "inbox", title: "Unified Inbox", desktop: { x: 0, y: 0, w: 8, h: 9 } },
      { type: "notifications", title: "Mentions & Replies", desktop: { x: 8, y: 0, w: 4, h: 9 }, config: { kinds: ["MENTION", "REPLY", "COMMENT"] } },
      { type: "notes", title: "Team Notes", desktop: { x: 0, y: 9, w: 6, h: 5 } },
      { type: "analytics", title: "Message Volume", desktop: { x: 6, y: 9, w: 6, h: 5 }, config: { metrics: ["engagement"], days: 14 } },
    ],
  },
  {
    key: "monitoring",
    name: "Brand Monitoring",
    description: "Mentions, keywords, sentiment and emerging trends",
    widgets: [
      { type: "monitoring", title: "Brand Mentions", desktop: { x: 0, y: 0, w: 7, h: 8 } },
      { type: "trending", title: "Trending Topics", desktop: { x: 7, y: 0, w: 5, h: 8 } },
      { type: "notifications", title: "Mentions", desktop: { x: 0, y: 8, w: 6, h: 6 }, config: { kinds: ["MENTION"] } },
      { type: "feed", title: "Competitor Watch", desktop: { x: 6, y: 8, w: 6, h: 6 } },
    ],
  },
  {
    key: "marketing",
    name: "Marketing Analytics",
    description: "Reach, impressions, clicks and campaign comparisons",
    widgets: [
      { type: "analytics", title: "Impressions & Reach", desktop: { x: 0, y: 0, w: 8, h: 6 }, config: { metrics: ["impressions", "reach"], days: 30 } },
      { type: "analytics", title: "Link Clicks", desktop: { x: 8, y: 0, w: 4, h: 6 }, config: { metrics: ["link_clicks"], days: 30 } },
      { type: "analytics", title: "Follower Growth", desktop: { x: 0, y: 6, w: 6, h: 6 }, config: { metrics: ["followers"], days: 90 } },
      { type: "scheduled", title: "Campaign Calendar", desktop: { x: 6, y: 6, w: 6, h: 6 } },
    ],
  },
  {
    key: "community",
    name: "Community Management",
    description: "Conversations, notifications and member activity",
    widgets: [
      { type: "inbox", title: "Conversations", desktop: { x: 0, y: 0, w: 7, h: 8 } },
      { type: "notifications", title: "Activity", desktop: { x: 7, y: 0, w: 5, h: 8 } },
      { type: "feed", title: "Community Feed", desktop: { x: 0, y: 8, w: 7, h: 6 } },
      { type: "notes", title: "Moderation Notes", desktop: { x: 7, y: 8, w: 5, h: 6 } },
    ],
  },
  {
    key: "executive",
    name: "Executive Overview",
    description: "High-level KPIs across every connected platform",
    widgets: [
      { type: "analytics", title: "Followers (All Platforms)", desktop: { x: 0, y: 0, w: 6, h: 5 }, config: { metrics: ["followers"], days: 90 } },
      { type: "analytics", title: "Engagement Trend", desktop: { x: 6, y: 0, w: 6, h: 5 }, config: { metrics: ["engagement"], days: 90 } },
      { type: "analytics", title: "Impressions", desktop: { x: 0, y: 5, w: 6, h: 5 }, config: { metrics: ["impressions"], days: 30 } },
      { type: "scheduled", title: "Upcoming Content", desktop: { x: 6, y: 5, w: 6, h: 5 } },
    ],
  },
];

export const getTemplate = (key: string) =>
  DASHBOARD_TEMPLATES.find((t) => t.key === key);
