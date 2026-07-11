"use client";

import { useState } from "react";
import {
  BarChart3,
  Bell,
  Bookmark,
  CalendarClock,
  Inbox,
  Link2,
  ListTodo,
  Newspaper,
  PenSquare,
  Radar,
  Rss,
  TrendingUp,
} from "lucide-react";
import type { ConnectedAccountDto } from "@/lib/client/types";
import type { WidgetType } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { cn } from "@/lib/utils";

interface WidgetTypeMeta {
  type: WidgetType;
  label: string;
  description: string;
  icon: typeof Newspaper;
  needsAccounts: boolean;
  available: boolean;
}

const WIDGET_LIBRARY: WidgetTypeMeta[] = [
  { type: "feed", label: "Feed", description: "Recent posts from selected accounts", icon: Newspaper, needsAccounts: true, available: true },
  { type: "notifications", label: "Notifications", description: "Mentions, replies, follows and reactions", icon: Bell, needsAccounts: true, available: true },
  { type: "analytics", label: "Analytics", description: "Charts for followers, reach and engagement", icon: BarChart3, needsAccounts: true, available: true },
  { type: "inbox", label: "Unified Inbox", description: "Messages and conversations in one place", icon: Inbox, needsAccounts: true, available: true },
  { type: "scheduled", label: "Content Calendar", description: "Scheduled, draft and published posts", icon: CalendarClock, needsAccounts: false, available: true },
  { type: "composer", label: "Composer", description: "Create posts for multiple platforms", icon: PenSquare, needsAccounts: false, available: false },
  { type: "monitoring", label: "Brand Monitoring", description: "Keywords, competitors and sentiment", icon: Radar, needsAccounts: false, available: false },
  { type: "trending", label: "Trending", description: "Trending hashtags and topics", icon: TrendingUp, needsAccounts: false, available: false },
  { type: "bookmarks", label: "Bookmarks", description: "Saved posts in folders", icon: Bookmark, needsAccounts: false, available: false },
  { type: "notes", label: "Notes & Tasks", description: "Notes and follow-ups for your team", icon: ListTodo, needsAccounts: false, available: false },
  { type: "rss", label: "RSS Feed", description: "Any RSS or Atom feed", icon: Rss, needsAccounts: false, available: false },
  { type: "link", label: "Quick Link", description: "Shortcut to an external page", icon: Link2, needsAccounts: false, available: false },
];

interface Props {
  open: boolean;
  accounts: ConnectedAccountDto[];
  onClose: () => void;
  onAdd: (input: {
    type: WidgetType;
    title: string;
    connectedAccountId?: string;
    config: Record<string, unknown>;
  }) => void;
}

export function AddWidgetDialog({ open, accounts, onClose, onAdd }: Props) {
  const [selectedType, setSelectedType] = useState<WidgetTypeMeta | null>(null);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);

  function reset() {
    setSelectedType(null);
    setSelectedAccounts([]);
  }

  function add() {
    if (!selectedType) return;
    onAdd({
      type: selectedType.type,
      title: selectedType.label,
      connectedAccountId: selectedAccounts[0],
      config: selectedAccounts.length > 0 ? { accountIds: selectedAccounts } : {},
    });
    reset();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add widget</DialogTitle>
          <DialogDescription>
            {selectedType
              ? `Choose accounts for the ${selectedType.label} widget`
              : "Pick a widget type from the library"}
          </DialogDescription>
        </DialogHeader>

        {!selectedType ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WIDGET_LIBRARY.map((item) => (
              <button
                key={item.type}
                type="button"
                disabled={!item.available}
                onClick={() =>
                  item.needsAccounts ? setSelectedType(item) : (setSelectedType(item), undefined)
                }
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                  item.available ? "hover:border-primary hover:bg-accent" : "opacity-50",
                )}
              >
                <item.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {item.label}
                    {!item.available ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        soon
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{item.description}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {selectedType.needsAccounts ? (
              accounts.length === 0 ? (
                <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No connected accounts yet. You can add the widget now and pick accounts later, or
                  connect accounts first.
                </p>
              ) : (
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                  {accounts.map((account) => (
                    <label
                      key={account.id}
                      className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm hover:bg-accent"
                    >
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={selectedAccounts.includes(account.id)}
                        onChange={() =>
                          setSelectedAccounts((s) =>
                            s.includes(account.id) ? s.filter((v) => v !== account.id) : [...s, account.id],
                          )
                        }
                      />
                      <ProviderBadge
                        providerId={account.providerId}
                        metadata={account.metadata}
                        isDemo={account.isDemo}
                        className="h-4 w-4 text-[8px]"
                      />
                      <span className="truncate">{account.displayName}</span>
                      {account.handle ? (
                        <span className="truncate text-xs text-muted-foreground">@{account.handle}</span>
                      ) : null}
                    </label>
                  ))}
                </div>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                This widget doesn&apos;t need an account.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          {selectedType ? (
            <>
              <Button variant="outline" onClick={() => setSelectedType(null)}>
                Back
              </Button>
              <Button onClick={add}>Add widget</Button>
            </>
          ) : (
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
