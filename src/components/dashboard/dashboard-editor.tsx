"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Responsive, WidthProvider, type Layout, type Layouts } from "react-grid-layout";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Download,
  Expand,
  FileUp,
  LayoutGrid,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Share2,
  Star,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { api } from "@/lib/client/api";
import type { ConnectedAccountDto, DashboardDto, DashboardListItem, WidgetDto } from "@/lib/client/types";
import type { WidgetLayouts, WidgetType } from "@/lib/schemas";
import { useEditorStore } from "@/stores/editor";
import { useAccounts } from "@/hooks/use-widget-data";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { Skeleton } from "@/components/ui/skeleton";
import { WidgetFrame, type WidgetFrameActions } from "@/components/dashboard/widget-frame";
import { AddWidgetDialog } from "@/components/dashboard/add-widget-dialog";
import { WidgetSettingsDialog } from "@/components/dashboard/widget-settings-dialog";
import { cn } from "@/lib/utils";

const ResponsiveGrid = WidthProvider(Responsive);

// Custom breakpoint names keep the mapping to stored layouts direct.
const BREAKPOINTS = { desktop: 996, tablet: 640, mobile: 0 };
const COLS = { desktop: 12, tablet: 8, mobile: 4 };
const WIDGET_QUERY_KEYS: Record<string, string> = {
  feed: "feed",
  notifications: "notifications",
  analytics: "analytics",
  inbox: "inbox",
  scheduled: "scheduled",
};

type LayoutMap = Record<string, WidgetLayouts>;

function widgetsToRglLayouts(widgets: WidgetDto[]): Layouts {
  const result: Layouts = { desktop: [], tablet: [], mobile: [] };
  for (const widget of widgets) {
    for (const bp of ["desktop", "tablet", "mobile"] as const) {
      const item = widget.layouts[bp];
      result[bp]!.push({
        i: widget.id,
        x: item.x,
        y: item.y,
        w: item.w,
        h: widget.isMinimized ? 1 : item.h,
        minW: Math.min(widget.minW, COLS[bp]),
        minH: widget.isMinimized ? 1 : widget.minH,
        maxW: COLS[bp],
        static: widget.isLocked,
      });
    }
  }
  return result;
}

function rglToLayoutMap(all: Layouts, widgets: WidgetDto[]): LayoutMap {
  const map: LayoutMap = {};
  for (const widget of widgets) {
    const next = { ...widget.layouts };
    for (const bp of ["desktop", "tablet", "mobile"] as const) {
      const item = all[bp]?.find((l: Layout) => l.i === widget.id);
      if (item) {
        // Never persist the collapsed height of a minimized widget.
        const h = widget.isMinimized ? widget.layouts[bp].h : item.h;
        next[bp] = { x: item.x, y: item.y, w: item.w, h };
      }
    }
    map[widget.id] = next;
  }
  return map;
}

export function DashboardEditor({ dashboardId }: { dashboardId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    editMode,
    saveStatus,
    maximizedWidgetId,
    undoStack,
    redoStack,
    setEditMode,
    setSaveStatus,
    setMaximized,
    pushUndo,
    undo,
    redo,
    clearHistory,
  } = useEditorStore();

  const dashboardQuery = useQuery({
    queryKey: ["dashboard", dashboardId],
    queryFn: () => api<DashboardDto>(`/api/dashboards/${dashboardId}`),
  });
  const dashboardsQuery = useQuery({
    queryKey: ["dashboards"],
    queryFn: () => api<{ dashboards: DashboardListItem[] }>("/api/dashboards"),
  });
  const accountsQuery = useAccounts();
  const accounts: ConnectedAccountDto[] = accountsQuery.data?.accounts ?? [];

  const [widgets, setWidgets] = useState<WidgetDto[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsWidget, setSettingsWidget] = useState<WidgetDto | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [refreshing, setRefreshing] = useState<Set<string>>(new Set());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Sync local widget state from the server snapshot.
  useEffect(() => {
    if (dashboardQuery.data) {
      setWidgets(dashboardQuery.data.widgets);
      clearHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardQuery.dataUpdatedAt]);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const currentLayoutMap = useMemo(() => {
    const map: LayoutMap = {};
    for (const w of widgets) map[w.id] = w.layouts;
    return map;
  }, [widgets]);

  // --- persistence -----------------------------------------------------------

  const persistLayouts = useCallback(
    (map: LayoutMap) => {
      setSaveStatus("pending");
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSaveStatus("saving");
        try {
          await api(`/api/dashboards/${dashboardId}/layout`, {
            method: "PUT",
            body: JSON.stringify({ layouts: map }),
          });
          setSaveStatus("saved");
        } catch {
          setSaveStatus("error");
          toast({ title: "Failed to save layout", variant: "destructive" });
        }
      }, 800);
    },
    [dashboardId, setSaveStatus],
  );

  const applyLayoutMap = useCallback(
    (map: LayoutMap) => {
      setWidgets((prev) => prev.map((w) => (map[w.id] ? { ...w, layouts: map[w.id]! } : w)));
      persistLayouts(map);
    },
    [persistLayouts],
  );

  const onLayoutChange = useCallback(
    (_current: Layout[], all: Layouts) => {
      if (!editMode) return;
      const next = rglToLayoutMap(all, widgets);
      const changed = JSON.stringify(next) !== JSON.stringify(currentLayoutMap);
      if (!changed) return;
      pushUndo(currentLayoutMap);
      applyLayoutMap(next);
    },
    [editMode, widgets, currentLayoutMap, pushUndo, applyLayoutMap],
  );

  // --- widget mutations -------------------------------------------------------

  const updateWidgetMutation = useMutation({
    mutationFn: ({ widgetId, patch }: { widgetId: string; patch: Record<string, unknown> }) =>
      api<WidgetDto>(`/api/widgets/${widgetId}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: (updated) => {
      setWidgets((prev) => prev.map((w) => (w.id === updated.id ? { ...w, ...updated } : w)));
    },
    onError: () => toast({ title: "Failed to update widget", variant: "destructive" }),
  });

  const addWidgetMutation = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      api<WidgetDto>(`/api/dashboards/${dashboardId}/widgets`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: (widget) => setWidgets((prev) => [...prev, widget]),
    onError: () => toast({ title: "Failed to add widget", variant: "destructive" }),
  });

  const deleteWidgetMutation = useMutation({
    mutationFn: (widgetId: string) =>
      api<{ snapshot: Record<string, unknown> }>(`/api/widgets/${widgetId}`, { method: "DELETE" }),
    onSuccess: ({ snapshot }, widgetId) => {
      setWidgets((prev) => prev.filter((w) => w.id !== widgetId));
      toast({
        title: "Widget removed",
        action: {
          label: "Undo",
          onClick: () => {
            const { dashboardId: _ignored, ...input } = snapshot as { dashboardId?: string } & Record<string, unknown>;
            addWidgetMutation.mutate(input);
          },
        },
      });
    },
    onError: () => toast({ title: "Failed to remove widget", variant: "destructive" }),
  });

  const duplicateWidgetMutation = useMutation({
    mutationFn: (widgetId: string) =>
      api<WidgetDto>(`/api/widgets/${widgetId}/duplicate`, { method: "POST" }),
    onSuccess: (widget) => setWidgets((prev) => [...prev, widget]),
  });

  // --- widget frame actions ---------------------------------------------------

  const frameActions: WidgetFrameActions = {
    onRefresh: async (widget) => {
      setRefreshing((s) => new Set(s).add(widget.id));
      try {
        const accountIds = Array.isArray(widget.config.accountIds)
          ? (widget.config.accountIds as string[])
          : widget.connectedAccountId
            ? [widget.connectedAccountId]
            : [];
        await Promise.all(
          accountIds.map((id) => api(`/api/accounts/${id}/sync`, { method: "POST" })),
        );
        const key = WIDGET_QUERY_KEYS[widget.type];
        if (key) await queryClient.invalidateQueries({ queryKey: [key] });
        await queryClient.invalidateQueries({ queryKey: ["accounts"] });
      } finally {
        setRefreshing((s) => {
          const next = new Set(s);
          next.delete(widget.id);
          return next;
        });
      }
    },
    onOpenSettings: (widget) => setSettingsWidget(widget),
    onRename: (widget) => setSettingsWidget(widget),
    onToggleMinimize: (widget) => {
      if (!widget.isMinimized) {
        updateWidgetMutation.mutate({
          widgetId: widget.id,
          patch: {
            isMinimized: true,
            config: { ...widget.config, _restoreLayouts: widget.layouts },
          },
        });
      } else {
        const restore = (widget.config._restoreLayouts as WidgetLayouts | undefined) ?? widget.layouts;
        const { _restoreLayouts: _drop, ...config } = widget.config;
        updateWidgetMutation.mutate({
          widgetId: widget.id,
          patch: { isMinimized: false, layouts: restore, config },
        });
      }
    },
    onMaximize: (widget) => setMaximized(maximizedWidgetId === widget.id ? null : widget.id),
    onDuplicate: (widget) => duplicateWidgetMutation.mutate(widget.id),
    onDelete: (widget) => deleteWidgetMutation.mutate(widget.id),
    onToggleLock: (widget) =>
      updateWidgetMutation.mutate({ widgetId: widget.id, patch: { isLocked: !widget.isLocked } }),
    onDensityChange: (widget, density) =>
      updateWidgetMutation.mutate({ widgetId: widget.id, patch: { density } }),
  };

  // --- dashboard-level actions --------------------------------------------------

  const dashboard = dashboardQuery.data;

  async function renameDashboard() {
    if (!renameValue.trim()) return;
    await api(`/api/dashboards/${dashboardId}`, {
      method: "PATCH",
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    setRenameOpen(false);
    queryClient.invalidateQueries({ queryKey: ["dashboard", dashboardId] });
    queryClient.invalidateQueries({ queryKey: ["dashboards"] });
  }

  async function duplicateDashboard() {
    const copy = await api<{ id: string }>(`/api/dashboards/${dashboardId}/duplicate`, {
      method: "POST",
    });
    queryClient.invalidateQueries({ queryKey: ["dashboards"] });
    router.push(`/dashboards/${copy.id}`);
  }

  async function deleteDashboard() {
    await api(`/api/dashboards/${dashboardId}`, { method: "DELETE" });
    queryClient.invalidateQueries({ queryKey: ["dashboards"] });
    router.push("/dashboards");
  }

  async function makeDefault() {
    await api(`/api/dashboards/${dashboardId}`, {
      method: "PATCH",
      body: JSON.stringify({ isDefault: true }),
    });
    queryClient.invalidateQueries({ queryKey: ["dashboards"] });
    toast({ title: "Set as default dashboard" });
  }

  async function resetLayout() {
    const updated = await api<DashboardDto>(`/api/dashboards/${dashboardId}/reset`, {
      method: "POST",
    });
    setWidgets(updated.widgets);
    clearHistory();
    toast({ title: "Dashboard reset to template layout" });
  }

  async function shareDashboard() {
    const { url } = await api<{ url: string }>(`/api/dashboards/${dashboardId}/share`, {
      method: "POST",
      body: JSON.stringify({ expiresInDays: 30 }),
    });
    const full = `${window.location.origin}${url}`;
    await navigator.clipboard.writeText(full).catch(() => undefined);
    toast({
      title: "Read-only share link created",
      description: "Copied to clipboard. Valid for 30 days.",
    });
  }

  async function importDashboard(file: File) {
    try {
      const text = await file.text();
      const created = await api<{ id: string }>(`/api/dashboards/import`, {
        method: "POST",
        body: text,
      });
      queryClient.invalidateQueries({ queryKey: ["dashboards"] });
      router.push(`/dashboards/${created.id}`);
      toast({ title: "Dashboard imported" });
    } catch (error) {
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : "Invalid dashboard file",
        variant: "destructive",
      });
    }
  }

  function handleUndo() {
    const previous = undo(currentLayoutMap);
    if (previous) applyLayoutMap(previous);
  }
  function handleRedo() {
    const next = redo(currentLayoutMap);
    if (next) applyLayoutMap(next);
  }

  // Escape closes the maximized overlay.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMaximized(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMaximized]);

  if (dashboardQuery.isPending) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      </div>
    );
  }
  if (dashboardQuery.isError || !dashboard) {
    return (
      <div className="p-6">
        <p className="text-sm text-destructive">
          Couldn&apos;t load this dashboard. It may have been deleted or you may not have access.
        </p>
        <Button variant="outline" className="mt-3" onClick={() => router.push("/dashboards")}>
          Back to dashboards
        </Button>
      </div>
    );
  }

  const maximized = widgets.find((w) => w.id === maximizedWidgetId);
  const rglLayouts = widgetsToRglLayouts(widgets);

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="max-w-56 px-2 text-base font-semibold">
              <span className="truncate">{dashboard.name}</span>
              {dashboard.isDefault ? <Star className="!size-3.5 fill-amber-400 text-amber-400" /> : null}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>Switch dashboard</DropdownMenuLabel>
            {(dashboardsQuery.data?.dashboards ?? []).map((d) => (
              <DropdownMenuItem key={d.id} onClick={() => router.push(`/dashboards/${d.id}`)}>
                <span className="truncate">{d.name}</span>
                {d.id === dashboardId ? <Check className="ml-auto" /> : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/dashboards")}>
              <LayoutGrid /> Manage dashboards
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <span
          className={cn(
            "hidden text-xs sm:inline",
            saveStatus === "error" ? "text-destructive" : "text-muted-foreground",
          )}
          role="status"
        >
          {saveStatus === "saved" && "All changes saved"}
          {saveStatus === "pending" && "Unsaved changes…"}
          {saveStatus === "saving" && (
            <span className="inline-flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> Saving…
            </span>
          )}
          {saveStatus === "error" && "Save failed — will retry on next change"}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {editMode ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo layout change"
              >
                <Undo2 />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo layout change"
              >
                <Redo2 />
              </Button>
            </>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
            <Plus /> Add widget
          </Button>
          <Button
            variant={editMode ? "default" : "outline"}
            size="sm"
            onClick={() => setEditMode(!editMode)}
            aria-pressed={editMode}
          >
            {editMode ? (
              <>
                <Check /> Done
              </>
            ) : (
              <>
                <Pencil /> Edit layout
              </>
            )}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Dashboard actions">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                onClick={() => {
                  setRenameValue(dashboard.name);
                  setRenameOpen(true);
                }}
              >
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={duplicateDashboard}>
                <Copy /> Duplicate dashboard
              </DropdownMenuItem>
              <DropdownMenuItem onClick={makeDefault} disabled={dashboard.isDefault}>
                <Star /> Set as default
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href={`/api/dashboards/${dashboardId}/export`} download>
                  <Download /> Export as JSON
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => importInputRef.current?.click()}>
                <FileUp /> Import dashboard…
              </DropdownMenuItem>
              <DropdownMenuItem onClick={shareDashboard}>
                <Share2 /> Create share link
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                }
              >
                <Expand /> Toggle fullscreen
              </DropdownMenuItem>
              <DropdownMenuItem onClick={resetLayout}>
                <RotateCcw /> Reset to template
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={deleteDashboard}
              >
                <Trash2 /> Delete dashboard
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto">
        {widgets.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 p-6 text-center">
            <LayoutGrid className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">This dashboard is empty</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Add your first widget to start monitoring your social accounts.
            </p>
            <Button onClick={() => setAddOpen(true)}>
              <Plus /> Add widget
            </Button>
          </div>
        ) : (
          <ResponsiveGrid
            className="p-3"
            breakpoints={BREAKPOINTS}
            cols={COLS}
            layouts={rglLayouts}
            rowHeight={64}
            margin={[12, 12]}
            draggableHandle=".widget-drag-handle"
            isDraggable={editMode}
            isResizable={editMode}
            onLayoutChange={onLayoutChange}
            compactType="vertical"
            useCSSTransforms
          >
            {widgets.map((widget) => (
              <div key={widget.id}>
                <WidgetFrame
                  widget={widget}
                  editMode={editMode}
                  isRefreshing={refreshing.has(widget.id)}
                  actions={frameActions}
                />
              </div>
            ))}
          </ResponsiveGrid>
        )}
      </div>

      {/* Maximized overlay */}
      {maximized ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/60 p-4 sm:p-8" role="dialog" aria-modal="true">
          <div className="mx-auto flex h-full w-full max-w-5xl flex-col">
            <div className="flex justify-end pb-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMaximized(null)}
                aria-label="Close fullscreen widget"
              >
                <X /> Close
              </Button>
            </div>
            <div className="min-h-0 flex-1">
              <WidgetFrame widget={maximized} editMode={false} isMaximized actions={frameActions} />
            </div>
          </div>
        </div>
      ) : null}

      {/* Dialogs */}
      <AddWidgetDialog
        open={addOpen}
        accounts={accounts}
        onClose={() => setAddOpen(false)}
        onAdd={(input: { type: WidgetType; title: string; connectedAccountId?: string; config: Record<string, unknown> }) =>
          addWidgetMutation.mutate(input)
        }
      />
      <WidgetSettingsDialog
        widget={settingsWidget}
        accounts={accounts}
        onClose={() => setSettingsWidget(null)}
        onSave={(widgetId, patch) => updateWidgetMutation.mutate({ widgetId, patch })}
      />
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename dashboard</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            maxLength={100}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && renameDashboard()}
            aria-label="Dashboard name"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button onClick={renameDashboard}>Rename</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <input
        ref={importInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) importDashboard(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
