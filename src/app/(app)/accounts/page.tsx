"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { api } from "@/lib/client/api";
import type { ConnectedAccountDto } from "@/lib/client/types";
import { PROVIDERS, providerById } from "@/lib/providers-meta";
import { formatCompactNumber, formatRelativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ProviderBadge } from "@/components/widgets/provider-badge";

interface DemoFixture {
  externalId: string;
  platform: string;
  displayName: string;
  handle: string;
}

interface ProviderInfo {
  id: string;
  name: string;
  adapter: "live" | "mock";
  connectable: boolean;
  requirements: string[];
}

export default function AccountsPage() {
  const queryClient = useQueryClient();
  const [demoOpen, setDemoOpen] = useState(false);
  const [selectedFixtures, setSelectedFixtures] = useState<string[]>([]);

  const accountsQuery = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<{ accounts: ConnectedAccountDto[] }>("/api/accounts"),
  });
  const demoQuery = useQuery({
    queryKey: ["demo-accounts"],
    queryFn: () => api<{ demoMode: boolean; available: DemoFixture[] }>("/api/accounts/demo"),
  });
  const providersQuery = useQuery({
    queryKey: ["providers"],
    queryFn: () => api<{ providers: ProviderInfo[] }>("/api/providers"),
  });

  const connectDemo = useMutation({
    mutationFn: (externalIds: string[]) =>
      api("/api/accounts/demo", { method: "POST", body: JSON.stringify({ externalIds }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      setDemoOpen(false);
      setSelectedFixtures([]);
      toast({ title: "Demo accounts connected", description: "Sample data is being generated." });
    },
    onError: (error) =>
      toast({ title: "Failed to connect demo accounts", description: error.message, variant: "destructive" }),
  });

  const syncMutation = useMutation({
    mutationFn: (accountId: string) => api(`/api/accounts/${accountId}/sync`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      toast({ title: "Synchronization triggered" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (accountId: string) => api(`/api/accounts/${accountId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      toast({ title: "Account disconnected", description: "Stored tokens and synced data were removed." });
    },
  });

  const accounts = accountsQuery.data?.accounts ?? [];
  const connectedFixtureIds = new Set(accounts.filter((a) => a.isDemo).map((a) => a.externalId));
  const availableFixtures = (demoQuery.data?.available ?? []).filter(
    (f) => !connectedFixtureIds.has(f.externalId),
  );
  const mastodonConnectable = providersQuery.data?.providers.find(
    (p) => p.id === "mastodon",
  )?.connectable;

  return (
    <div className="container max-w-5xl py-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Connected Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Social accounts available to widgets in your workspace.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          {mastodonConnectable ? (
            <Button variant="outline" asChild>
              <a href="/api/connect/mastodon">
                <Link2 /> Connect Mastodon
              </a>
            </Button>
          ) : null}
          {demoQuery.data?.demoMode ? (
            <Button onClick={() => setDemoOpen(true)}>
              <Plus /> Add demo accounts
            </Button>
          ) : null}
        </div>
      </div>

      {accountsQuery.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No accounts connected</CardTitle>
            <CardDescription>
              {demoQuery.data?.demoMode
                ? "Add demo accounts to explore SocialDash with realistic sample data, or connect a real platform."
                : "Connect a platform to start pulling data into your dashboards."}
            </CardDescription>
          </CardHeader>
          {demoQuery.data?.demoMode ? (
            <CardContent>
              <Button onClick={() => setDemoOpen(true)}>
                <Plus /> Add demo accounts
              </Button>
            </CardContent>
          ) : null}
        </Card>
      ) : (
        <ul className="space-y-3">
          {accounts.map((account) => {
            const problem =
              account.status !== "CONNECTED" || Boolean(account.lastSyncError);
            const tokenExpiry = account.credential?.expiresAt;
            return (
              <li key={account.id}>
                <Card>
                  <CardContent className="flex flex-wrap items-center gap-4 p-4">
                    {account.avatarUrl ? (
                      <img src={account.avatarUrl} alt="" className="h-11 w-11 rounded-full" />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <ProviderBadge
                          providerId={account.providerId}
                          metadata={account.metadata}
                          isDemo={account.isDemo}
                        />
                        <span className="font-medium">{account.displayName}</span>
                        {account.handle ? (
                          <span className="text-sm text-muted-foreground">@{account.handle}</span>
                        ) : null}
                        {account.isDemo ? <Badge variant="secondary">demo data</Badge> : null}
                        <Badge variant={account.status === "CONNECTED" ? "success" : "destructive"}>
                          {account.status.toLowerCase()}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {account.profile
                          ? `${formatCompactNumber(account.profile.followerCount)} followers · `
                          : ""}
                        {account.lastSyncAt
                          ? `synced ${formatRelativeTime(account.lastSyncAt)}`
                          : "never synced"}
                        {account.scopes.length > 0 ? ` · scopes: ${account.scopes.join(", ")}` : ""}
                        {tokenExpiry ? ` · token expires ${formatRelativeTime(tokenExpiry)}` : ""}
                      </p>
                      {problem ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-destructive">
                          <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
                          {account.lastSyncError ??
                            "Authorization problem — reconnect this account."}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => syncMutation.mutate(account.id)}
                        disabled={syncMutation.isPending}
                      >
                        <RefreshCw /> Sync now
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (window.confirm(`Disconnect ${account.displayName}? Stored tokens and synced data will be removed.`)) {
                            disconnectMutation.mutate(account.id);
                          }
                        }}
                      >
                        <Trash2 /> Disconnect
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mb-3 mt-10 text-lg font-semibold">Platform availability</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {PROVIDERS.filter((p) => p.id !== "demo").map((provider) => {
          const meta = providerById(provider.id)!;
          return (
            <Card key={provider.id}>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <ProviderBadge providerId={provider.id} />
                  <span className="font-medium">{meta.name}</span>
                  <Badge variant={provider.adapter === "live" ? "success" : "secondary"}>
                    {provider.adapter === "live" ? "adapter available" : "demo only"}
                  </Badge>
                </div>
                {provider.requirements.length > 0 ? (
                  <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
                    {provider.requirements.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={demoOpen} onOpenChange={setDemoOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add demo accounts</DialogTitle>
            <DialogDescription>
              Demo accounts use generated sample data and never contact real platforms.
            </DialogDescription>
          </DialogHeader>
          {availableFixtures.length === 0 ? (
            <p className="text-sm text-muted-foreground">All demo accounts are already connected.</p>
          ) : (
            <div className="space-y-1">
              {availableFixtures.map((fixture) => (
                <label
                  key={fixture.externalId}
                  className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={selectedFixtures.includes(fixture.externalId)}
                    onChange={() =>
                      setSelectedFixtures((s) =>
                        s.includes(fixture.externalId)
                          ? s.filter((v) => v !== fixture.externalId)
                          : [...s, fixture.externalId],
                      )
                    }
                  />
                  <ProviderBadge providerId={fixture.platform} className="h-4 w-4 text-[8px]" />
                  <span>{fixture.displayName}</span>
                  <span className="text-xs text-muted-foreground">@{fixture.handle}</span>
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDemoOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => connectDemo.mutate(selectedFixtures)}
              disabled={selectedFixtures.length === 0 || connectDemo.isPending}
            >
              {connectDemo.isPending ? "Connecting…" : `Connect ${selectedFixtures.length || ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
