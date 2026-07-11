"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, LayoutGrid, Plus, Star } from "lucide-react";
import { api } from "@/lib/client/api";
import type { DashboardListItem } from "@/lib/client/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

interface TemplateItem {
  key: string;
  name: string;
  description: string;
}

export default function DashboardsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [templateKey, setTemplateKey] = useState<string>("blank");
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const dashboardsQuery = useQuery({
    queryKey: ["dashboards"],
    queryFn: () => api<{ dashboards: DashboardListItem[] }>("/api/dashboards"),
  });
  const templatesQuery = useQuery({
    queryKey: ["dashboard-templates"],
    queryFn: () => api<{ templates: TemplateItem[] }>("/api/dashboards/templates"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api<{ id: string }>("/api/dashboards", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          templateKey: templateKey === "blank" ? undefined : templateKey,
        }),
      }),
    onSuccess: (dashboard) => {
      queryClient.invalidateQueries({ queryKey: ["dashboards"] });
      setCreateOpen(false);
      setName("");
      router.push(`/dashboards/${dashboard.id}`);
    },
    onError: () => toast({ title: "Failed to create dashboard", variant: "destructive" }),
  });

  async function importDashboard(file: File) {
    try {
      const text = await file.text();
      const created = await api<{ id: string }>("/api/dashboards/import", {
        method: "POST",
        body: text,
      });
      queryClient.invalidateQueries({ queryKey: ["dashboards"] });
      router.push(`/dashboards/${created.id}`);
    } catch (error) {
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : "Invalid file",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="container max-w-5xl py-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Dashboards</h1>
          <p className="text-sm text-muted-foreground">
            Create focused views for different workflows.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => importInputRef.current?.click()}>
            <FileUp /> Import
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> New dashboard
          </Button>
        </div>
      </div>

      {dashboardsQuery.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : dashboardsQuery.isError ? (
        <p className="text-sm text-destructive">Failed to load dashboards.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dashboardsQuery.data.dashboards.map((dashboard) => (
            <Link key={dashboard.id} href={`/dashboards/${dashboard.id}`}>
              <Card className="h-full transition-colors hover:border-primary">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <LayoutGrid className="h-4 w-4 text-primary" aria-hidden />
                    <span className="truncate">{dashboard.name}</span>
                    {dashboard.isDefault ? (
                      <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Default dashboard" />
                    ) : null}
                  </CardTitle>
                  {dashboard.description ? (
                    <CardDescription className="line-clamp-2">{dashboard.description}</CardDescription>
                  ) : null}
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    {dashboard._count.widgets} widget{dashboard._count.widgets === 1 ? "" : "s"}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New dashboard</DialogTitle>
            <DialogDescription>Start from a template or a blank canvas.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dashboard-name">Name</Label>
              <Input
                id="dashboard-name"
                value={name}
                maxLength={100}
                placeholder="e.g. Brand Monitoring"
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Template</Label>
              <Select value={templateKey} onValueChange={setTemplateKey}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="blank">Blank dashboard</SelectItem>
                  {(templatesQuery.data?.templates ?? []).map((t) => (
                    <SelectItem key={t.key} value={t.key}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {templateKey !== "blank" ? (
                <p className="text-xs text-muted-foreground">
                  {templatesQuery.data?.templates.find((t) => t.key === templateKey)?.description}
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!name.trim() || createMutation.isPending}
            >
              {createMutation.isPending ? "Creating…" : "Create"}
            </Button>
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
