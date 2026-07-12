"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WidgetDto } from "@/lib/client/types";
import { useAnalyticsData } from "@/hooks/use-widget-data";
import { formatCompactNumber } from "@/lib/utils";
import { WidgetEmpty, WidgetError, WidgetLoading } from "@/components/widgets/widget-states";
import { widgetAccountIds } from "@/components/widgets/widget-utils";

const SERIES_COLORS = ["#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444"];

const METRIC_LABELS: Record<string, string> = {
  followers: "Followers",
  impressions: "Impressions",
  reach: "Reach",
  engagement: "Engagement",
  likes: "Likes",
  video_views: "Video views",
  link_clicks: "Link clicks",
};

export function AnalyticsWidget({ widget }: { widget: WidgetDto }) {
  const accountIds = widgetAccountIds(widget);
  const metrics = Array.isArray(widget.config.metrics)
    ? (widget.config.metrics as string[])
    : ["followers"];
  const days = typeof widget.config.days === "number" ? widget.config.days : 30;
  const query = useAnalyticsData({
    accountIds,
    metrics,
    days,
    refreshIntervalSec: widget.refreshIntervalSec,
  });

  if (accountIds.length === 0) {
    return <WidgetEmpty title="No account selected" hint="Choose accounts in widget settings." />;
  }
  if (query.isPending) return <WidgetLoading />;
  if (query.isError) return <WidgetError message={query.error.message} onRetry={() => query.refetch()} />;
  if (query.data.series.length === 0 || query.data.series.every((s) => s.points.length === 0)) {
    return <WidgetEmpty title="No metrics yet" hint="Analytics appear after the first sync." />;
  }

  // Merge series into one row per day for the chart.
  const byDate = new Map<string, Record<string, number | string>>();
  for (const series of query.data.series) {
    for (const point of series.points) {
      const row = byDate.get(point.date) ?? { date: point.date };
      row[series.metric] = point.value;
      byDate.set(point.date, row);
    }
  }
  const rows = [...byDate.values()].sort((a, b) =>
    String(a.date).localeCompare(String(b.date)),
  );
  const latest = query.data.series.map((s) => ({
    metric: s.metric,
    value: s.points[s.points.length - 1]?.value ?? 0,
  }));

  return (
    <div className="flex h-full flex-col p-3">
      <div className="mb-2 flex flex-wrap gap-4">
        {latest.map((entry, i) => (
          <div key={entry.metric}>
            <p className="text-xs text-muted-foreground">
              <span
                className="mr-1.5 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }}
                aria-hidden
              />
              {METRIC_LABELS[entry.metric] ?? entry.metric}
            </p>
            <p className="text-lg font-semibold tabular-nums">{formatCompactNumber(entry.value)}</p>
          </div>
        ))}
        <p className="ml-auto self-end text-xs text-muted-foreground">last {days} days</p>
      </div>
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
            <defs>
              {query.data.series.map((s, i) => (
                <linearGradient key={s.metric} id={`grad-${widget.id}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES_COLORS[i % SERIES_COLORS.length]} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={SERIES_COLORS[i % SERIES_COLORS.length]} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10 }}
              tickFormatter={(v: string) => v.slice(5)}
              interval="preserveStartEnd"
              minTickGap={40}
            />
            <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatCompactNumber(v)} width={52} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: 8,
                fontSize: 12,
                color: "hsl(var(--popover-foreground))",
              }}
              formatter={(value: number, name: string) => [
                formatCompactNumber(value),
                METRIC_LABELS[name] ?? name,
              ]}
            />
            {query.data.series.map((s, i) => (
              <Area
                key={s.metric}
                type="monotone"
                dataKey={s.metric}
                stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                fill={`url(#grad-${widget.id}-${i})`}
                strokeWidth={2}
                dot={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
