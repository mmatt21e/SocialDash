import { describe, expect, it } from "vitest";
import { DASHBOARD_TEMPLATES, deriveLayouts } from "@/server/services/templates";
import { GRID_COLS, widgetLayoutsSchema } from "@/lib/schemas";

describe("dashboard templates", () => {
  it("includes the expected built-in templates", () => {
    const keys = DASHBOARD_TEMPLATES.map((t) => t.key);
    for (const key of ["overview", "creator", "support", "monitoring", "marketing", "community", "executive"]) {
      expect(keys).toContain(key);
    }
  });

  it("derives valid, in-bounds layouts for every breakpoint", () => {
    for (const template of DASHBOARD_TEMPLATES) {
      template.widgets.forEach((widget, i) => {
        const layouts = deriveLayouts(widget, i);
        expect(widgetLayoutsSchema.safeParse(layouts).success).toBe(true);
        for (const bp of ["desktop", "tablet", "mobile"] as const) {
          const item = layouts[bp];
          expect(item.x + item.w).toBeLessThanOrEqual(GRID_COLS[bp]);
        }
      });
    }
  });
});
