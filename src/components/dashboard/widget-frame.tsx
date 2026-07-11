"use client";

import {
  Copy,
  GripVertical,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Minus,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import type { WidgetDto } from "@/lib/client/types";
import { formatRelativeTime, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ProviderBadge } from "@/components/widgets/provider-badge";
import { WidgetRenderer } from "@/components/widgets/widget-renderer";

export interface WidgetFrameActions {
  onRefresh: (widget: WidgetDto) => void;
  onOpenSettings: (widget: WidgetDto) => void;
  onToggleMinimize: (widget: WidgetDto) => void;
  onMaximize: (widget: WidgetDto) => void;
  onDuplicate: (widget: WidgetDto) => void;
  onDelete: (widget: WidgetDto) => void;
  onRename: (widget: WidgetDto) => void;
  onToggleLock: (widget: WidgetDto) => void;
  onDensityChange: (widget: WidgetDto, density: WidgetDto["density"]) => void;
}

export function WidgetFrame({
  widget,
  editMode,
  isRefreshing,
  isMaximized,
  actions,
}: {
  widget: WidgetDto;
  editMode: boolean;
  isRefreshing?: boolean;
  isMaximized?: boolean;
  actions: WidgetFrameActions;
}) {
  const account = widget.connectedAccount;
  const stale =
    account?.lastSyncAt != null &&
    Date.now() - new Date(account.lastSyncAt).getTime() > 10 * 60 * 1000;
  const hasError = account?.status === "ERROR" || account?.status === "EXPIRED" || account?.status === "REVOKED";

  return (
    <section
      aria-label={widget.title}
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm",
        editMode && "ring-1 ring-primary/30",
      )}
    >
      <header
        className={cn(
          "flex h-9 shrink-0 items-center gap-1.5 border-b px-2",
          editMode && !widget.isLocked && "widget-drag-handle cursor-grab active:cursor-grabbing",
        )}
      >
        {editMode ? (
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : null}
        <ProviderBadge
          providerId={account?.providerId ?? widget.providerId}
          metadata={account?.metadata}
          isDemo={account?.isDemo}
          className="h-4 w-4 text-[8px]"
        />
        <h3 className="truncate text-sm font-medium">{widget.title}</h3>
        {account ? (
          <span className="hidden truncate text-xs text-muted-foreground sm:inline">
            {account.handle ? `@${account.handle}` : account.displayName}
          </span>
        ) : null}
        {account?.isDemo ? (
          <span className="rounded bg-violet-500/15 px-1 text-[9px] font-semibold uppercase text-violet-600 dark:text-violet-400">
            demo
          </span>
        ) : null}
        {hasError ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <TriangleAlert className="h-3.5 w-3.5 text-destructive" aria-label="Account connection problem" />
            </TooltipTrigger>
            <TooltipContent>
              Account status: {account?.status.toLowerCase()} — reconnect from Connected Accounts.
            </TooltipContent>
          </Tooltip>
        ) : stale ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="h-2 w-2 rounded-full bg-amber-500" aria-label="Data may be stale" />
            </TooltipTrigger>
            <TooltipContent>
              Data may be stale — last synced {formatRelativeTime(account!.lastSyncAt!)}
            </TooltipContent>
          </Tooltip>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center">
          {account?.lastSyncAt ? (
            <span className="mr-1 hidden text-[10px] text-muted-foreground lg:inline">
              {formatRelativeTime(account.lastSyncAt)}
            </span>
          ) : null}
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => actions.onRefresh(widget)}
            aria-label="Refresh widget"
          >
            <RefreshCw className={cn("!size-3.5", isRefreshing && "animate-spin")} />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => actions.onOpenSettings(widget)}
            aria-label="Widget settings"
          >
            <Settings2 className="!size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => actions.onToggleMinimize(widget)}
            aria-label={widget.isMinimized ? "Restore widget" : "Minimize widget"}
          >
            {widget.isMinimized ? <Plus className="!size-3.5" /> : <Minus className="!size-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => actions.onMaximize(widget)}
            aria-label={isMaximized ? "Exit fullscreen" : "Maximize widget"}
          >
            {isMaximized ? <Minimize2 className="!size-3.5" /> : <Maximize2 className="!size-3.5" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="iconSm" aria-label="More widget actions">
                <MoreVertical className="!size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => actions.onRename(widget)}>
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onDuplicate(widget)}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onToggleLock(widget)}>
                {widget.isLocked ? (
                  <>
                    <LockOpen /> Unlock position
                  </>
                ) : (
                  <>
                    <Lock /> Lock position
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs">Density</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={widget.density}
                onValueChange={(v) => actions.onDensityChange(widget, v as WidgetDto["density"])}
              >
                <DropdownMenuRadioItem value="COMPACT">Compact</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="COMFORTABLE">Comfortable</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="DETAILED">Detailed</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => actions.onDelete(widget)}
              >
                <Trash2 /> Remove widget
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {widget.isMinimized && !isMaximized ? null : (
        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="h-full overflow-y-auto">
            <WidgetRenderer widget={widget} />
          </div>
        </div>
      )}
    </section>
  );
}
