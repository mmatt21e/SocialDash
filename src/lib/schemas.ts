import { z } from "zod";

// Shared request/response validation. Used by API routes (input validation)
// and by dashboard import (untrusted JSON), so everything is strict.

export const BREAKPOINTS = ["desktop", "tablet", "mobile"] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

export const GRID_COLS: Record<Breakpoint, number> = { desktop: 12, tablet: 8, mobile: 4 };

export const layoutItemSchema = z.object({
  x: z.number().int().min(0).max(48),
  y: z.number().int().min(0).max(10_000),
  w: z.number().int().min(1).max(48),
  h: z.number().int().min(1).max(200),
});
export type LayoutItem = z.infer<typeof layoutItemSchema>;

export const widgetLayoutsSchema = z.object({
  desktop: layoutItemSchema,
  tablet: layoutItemSchema,
  mobile: layoutItemSchema,
});
export type WidgetLayouts = z.infer<typeof widgetLayoutsSchema>;

export const WIDGET_TYPES = [
  "feed",
  "notifications",
  "analytics",
  "inbox",
  "scheduled",
  "composer",
  "monitoring",
  "trending",
  "bookmarks",
  "notes",
  "rss",
  "link",
] as const;
export const widgetTypeSchema = z.enum(WIDGET_TYPES);
export type WidgetType = z.infer<typeof widgetTypeSchema>;

export const densitySchema = z.enum(["COMPACT", "COMFORTABLE", "DETAILED"]);

// Widget-type specific configuration; intentionally permissive (validated
// per-type at render time) but bounded to keep payloads sane.
export const widgetConfigSchema = z.record(z.unknown()).refine(
  (config) => JSON.stringify(config).length <= 20_000,
  { message: "Widget configuration too large" },
);

export const createWidgetSchema = z.object({
  type: widgetTypeSchema,
  title: z.string().trim().min(1).max(120),
  providerId: z.string().max(40).optional(),
  connectedAccountId: z.string().max(64).optional(),
  layouts: widgetLayoutsSchema.optional(),
  minW: z.number().int().min(1).max(12).optional(),
  minH: z.number().int().min(1).max(24).optional(),
  refreshIntervalSec: z.number().int().min(30).max(86_400).optional(),
  density: densitySchema.optional(),
  config: widgetConfigSchema.optional(),
});

export const updateWidgetSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  connectedAccountId: z.string().max(64).nullable().optional(),
  layouts: widgetLayoutsSchema.optional(),
  isMinimized: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  density: densitySchema.optional(),
  refreshIntervalSec: z.number().int().min(30).max(86_400).optional(),
  config: widgetConfigSchema.optional(),
});

// Bulk layout autosave: { widgetId: { desktop?, tablet?, mobile? } }
export const bulkLayoutSchema = z.object({
  layouts: z.record(z.string().max(64), widgetLayoutsSchema.partial()),
});

export const createDashboardSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  templateKey: z.string().max(50).optional(),
});

export const updateDashboardSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

// Export/import format. Versioned so the shape can evolve.
export const dashboardExportSchema = z.object({
  version: z.literal(1),
  kind: z.literal("socialdash.dashboard"),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  widgets: z
    .array(
      z.object({
        type: widgetTypeSchema,
        title: z.string().trim().min(1).max(120),
        providerId: z.string().max(40).nullable().optional(),
        layouts: widgetLayoutsSchema,
        minW: z.number().int().min(1).max(12),
        minH: z.number().int().min(1).max(24),
        density: densitySchema,
        refreshIntervalSec: z.number().int().min(30).max(86_400),
        config: widgetConfigSchema,
      }),
    )
    .max(60),
});
export type DashboardExport = z.infer<typeof dashboardExportSchema>;

export const feedQuerySchema = z.object({
  accountIds: z.array(z.string().max(64)).min(1).max(20),
  keyword: z.string().max(200).optional(),
  types: z.array(z.enum(["TEXT", "IMAGE", "VIDEO", "LINK", "POLL", "STORY", "SHORT"])).optional(),
  since: z.coerce.date().optional(),
  until: z.coerce.date().optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const analyticsQuerySchema = z.object({
  accountIds: z.array(z.string().max(64)).min(1).max(20),
  metrics: z.array(z.string().max(40)).min(1).max(10),
  days: z.coerce.number().int().min(1).max(365).default(30),
});
