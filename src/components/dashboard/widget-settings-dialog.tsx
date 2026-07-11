"use client";

import { useEffect, useState } from "react";
import type { ConnectedAccountDto, WidgetDto } from "@/lib/client/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { widgetAccountIds } from "@/components/widgets/widget-utils";

const REFRESH_OPTIONS = [
  { value: 60, label: "1 minute" },
  { value: 300, label: "5 minutes" },
  { value: 900, label: "15 minutes" },
  { value: 3600, label: "1 hour" },
];

const METRIC_OPTIONS = [
  "followers",
  "impressions",
  "reach",
  "engagement",
  "likes",
  "video_views",
  "link_clicks",
];

const NOTIFICATION_KINDS = ["MENTION", "REPLY", "COMMENT", "REACTION", "FOLLOW", "REPOST"];

interface Props {
  widget: WidgetDto | null;
  accounts: ConnectedAccountDto[];
  onClose: () => void;
  onSave: (widgetId: string, patch: Record<string, unknown>) => void;
}

export function WidgetSettingsDialog({ widget, accounts, onClose, onSave }: Props) {
  const [title, setTitle] = useState("");
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [refreshInterval, setRefreshInterval] = useState(300);
  const [keyword, setKeyword] = useState("");
  const [metrics, setMetrics] = useState<string[]>(["followers"]);
  const [days, setDays] = useState(30);
  const [kinds, setKinds] = useState<string[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);

  useEffect(() => {
    if (!widget) return;
    setTitle(widget.title);
    setSelectedAccounts(widgetAccountIds(widget));
    setRefreshInterval(widget.refreshIntervalSec);
    setKeyword(typeof widget.config.keyword === "string" ? widget.config.keyword : "");
    setMetrics(
      Array.isArray(widget.config.metrics) ? (widget.config.metrics as string[]) : ["followers"],
    );
    setDays(typeof widget.config.days === "number" ? widget.config.days : 30);
    setKinds(Array.isArray(widget.config.kinds) ? (widget.config.kinds as string[]) : []);
    setUnreadOnly(widget.config.unreadOnly === true);
  }, [widget]);

  if (!widget) return null;

  const usesAccounts = ["feed", "notifications", "analytics", "inbox"].includes(widget.type);

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function save() {
    if (!widget) return;
    const config: Record<string, unknown> = { ...widget.config, accountIds: selectedAccounts };
    if (widget.type === "feed") config.keyword = keyword || undefined;
    if (widget.type === "analytics") {
      config.metrics = metrics.length > 0 ? metrics : ["followers"];
      config.days = days;
    }
    if (widget.type === "notifications") {
      config.kinds = kinds.length > 0 ? kinds : undefined;
      config.unreadOnly = unreadOnly;
    }
    if (widget.type === "inbox") config.unreadOnly = unreadOnly;
    onSave(widget.id, {
      title: title.trim() || widget.title,
      refreshIntervalSec: refreshInterval,
      connectedAccountId: selectedAccounts[0] ?? null,
      config,
    });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Widget settings</DialogTitle>
          <DialogDescription>Configure “{widget.title}”</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="widget-title">Title</Label>
            <Input id="widget-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </div>

          {usesAccounts ? (
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Accounts</legend>
              {accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No connected accounts yet — add some from Connected Accounts.
                </p>
              ) : (
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
                  {accounts.map((account) => (
                    <label key={account.id} className="flex cursor-pointer items-center gap-2 rounded p-1 text-sm hover:bg-accent">
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={selectedAccounts.includes(account.id)}
                        onChange={() => setSelectedAccounts((s) => toggle(s, account.id))}
                      />
                      <ProviderBadge
                        providerId={account.providerId}
                        metadata={account.metadata}
                        isDemo={account.isDemo}
                        className="h-4 w-4 text-[8px]"
                      />
                      <span className="truncate">{account.displayName}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          ) : null}

          {widget.type === "feed" ? (
            <div className="space-y-1.5">
              <Label htmlFor="widget-keyword">Keyword filter</Label>
              <Input
                id="widget-keyword"
                placeholder="e.g. coffee"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
          ) : null}

          {widget.type === "analytics" ? (
            <>
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Metrics</legend>
                <div className="flex flex-wrap gap-1.5">
                  {METRIC_OPTIONS.map((metric) => (
                    <button
                      key={metric}
                      type="button"
                      onClick={() => setMetrics((s) => toggle(s, metric))}
                      className={
                        metrics.includes(metric)
                          ? "rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground"
                          : "rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-accent"
                      }
                      aria-pressed={metrics.includes(metric)}
                    >
                      {metric.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="space-y-1.5">
                <Label>Date range</Label>
                <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">Last 7 days</SelectItem>
                    <SelectItem value="14">Last 14 days</SelectItem>
                    <SelectItem value="30">Last 30 days</SelectItem>
                    <SelectItem value="90">Last 90 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}

          {widget.type === "notifications" ? (
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Notification types</legend>
              <div className="flex flex-wrap gap-1.5">
                {NOTIFICATION_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setKinds((s) => toggle(s, kind))}
                    className={
                      kinds.includes(kind)
                        ? "rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground"
                        : "rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-accent"
                    }
                    aria-pressed={kinds.includes(kind)}
                  >
                    {kind.toLowerCase()}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Leave empty to show all types.</p>
            </fieldset>
          ) : null}

          {widget.type === "notifications" || widget.type === "inbox" ? (
            <div className="flex items-center justify-between">
              <Label htmlFor="unread-only">Unread only</Label>
              <Switch id="unread-only" checked={unreadOnly} onCheckedChange={setUnreadOnly} />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>Refresh interval</Label>
            <Select value={String(refreshInterval)} onValueChange={(v) => setRefreshInterval(Number(v))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REFRESH_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={String(o.value)}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save settings</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
