import type { WidgetDto } from "@/lib/client/types";

/** Accounts a widget reads from: multi-select config wins, else the bound account. */
export function widgetAccountIds(widget: WidgetDto): string[] {
  const configured = widget.config.accountIds;
  if (Array.isArray(configured) && configured.length > 0) {
    return configured.filter((v): v is string => typeof v === "string");
  }
  return widget.connectedAccountId ? [widget.connectedAccountId] : [];
}

export function densityClasses(density: WidgetDto["density"]) {
  switch (density) {
    case "COMPACT":
      return { item: "py-1.5 gap-2", text: "text-xs", avatar: "h-6 w-6", showMeta: false };
    case "DETAILED":
      return { item: "py-3 gap-3", text: "text-sm", avatar: "h-9 w-9", showMeta: true };
    default:
      return { item: "py-2 gap-3", text: "text-sm", avatar: "h-8 w-8", showMeta: true };
  }
}
