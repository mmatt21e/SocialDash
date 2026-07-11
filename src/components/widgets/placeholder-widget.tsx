import { Construction } from "lucide-react";
import type { WidgetDto } from "@/lib/client/types";

const DESCRIPTIONS: Record<string, string> = {
  composer:
    "Multi-platform post composer with per-platform previews and scheduling. Publishing requires provider write permissions — arriving with the publishing phase.",
  monitoring:
    "Keyword, hashtag and competitor monitoring with estimated sentiment. Requires provider search APIs; ships in the monitoring phase.",
  trending: "Trending hashtags and topics per platform. Requires provider trend APIs.",
  bookmarks: "Saved posts organized into folders. Save posts from any feed widget to start.",
  notes: "Notes and follow-up tasks linked to posts and conversations.",
  rss: "Follow any RSS or Atom feed alongside your social content.",
  link: "Quick shortcut to an external tool or page.",
};

export function PlaceholderWidget({ widget }: { widget: WidgetDto }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
      <Construction className="h-6 w-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium">Coming in a later phase</p>
      <p className="max-w-xs text-xs text-muted-foreground">
        {DESCRIPTIONS[widget.type] ?? "This widget type is part of a later milestone."}
      </p>
    </div>
  );
}
