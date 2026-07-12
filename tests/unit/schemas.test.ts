import { describe, expect, it } from "vitest";
import { bulkLayoutSchema, dashboardExportSchema, createWidgetSchema } from "@/lib/schemas";

const validExport = {
  version: 1,
  kind: "socialdash.dashboard",
  name: "Imported",
  widgets: [
    {
      type: "feed",
      title: "My Feed",
      layouts: {
        desktop: { x: 0, y: 0, w: 6, h: 6 },
        tablet: { x: 0, y: 0, w: 8, h: 6 },
        mobile: { x: 0, y: 0, w: 4, h: 6 },
      },
      minW: 2,
      minH: 2,
      density: "COMFORTABLE",
      refreshIntervalSec: 300,
      config: {},
    },
  ],
};

describe("dashboard import validation", () => {
  it("accepts a valid export", () => {
    expect(dashboardExportSchema.safeParse(validExport).success).toBe(true);
  });

  it("rejects wrong kind/version", () => {
    expect(dashboardExportSchema.safeParse({ ...validExport, kind: "other" }).success).toBe(false);
    expect(dashboardExportSchema.safeParse({ ...validExport, version: 2 }).success).toBe(false);
  });

  it("rejects unknown widget types", () => {
    const bad = structuredClone(validExport);
    (bad.widgets[0] as { type: string }).type = "evil-widget";
    expect(dashboardExportSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects out-of-range layout values", () => {
    const bad = structuredClone(validExport);
    bad.widgets[0]!.layouts.desktop.w = 0;
    expect(dashboardExportSchema.safeParse(bad).success).toBe(false);
    const bad2 = structuredClone(validExport);
    bad2.widgets[0]!.layouts.desktop.x = -1;
    expect(dashboardExportSchema.safeParse(bad2).success).toBe(false);
  });

  it("rejects oversized widget config payloads", () => {
    const bad = structuredClone(validExport);
    bad.widgets[0]!.config = { blob: "x".repeat(30_000) };
    expect(dashboardExportSchema.safeParse(bad).success).toBe(false);
  });
});

describe("widget schemas", () => {
  it("enforces refresh interval bounds", () => {
    expect(createWidgetSchema.safeParse({ type: "feed", title: "T", refreshIntervalSec: 5 }).success).toBe(false);
    expect(createWidgetSchema.safeParse({ type: "feed", title: "T", refreshIntervalSec: 60 }).success).toBe(true);
  });

  it("validates bulk layout maps", () => {
    const ok = bulkLayoutSchema.safeParse({
      layouts: { w1: { desktop: { x: 0, y: 0, w: 4, h: 4 } } },
    });
    expect(ok.success).toBe(true);
    const bad = bulkLayoutSchema.safeParse({ layouts: { w1: { desktop: { x: 0 } } } });
    expect(bad.success).toBe(false);
  });
});
