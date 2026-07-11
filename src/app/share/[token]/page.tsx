import { LayoutDashboard } from "lucide-react";
import { getSharedDashboard } from "@/server/services/dashboards";
import type { WidgetLayouts } from "@/lib/schemas";

export const dynamic = "force-dynamic";

// Read-only shared dashboard view. Shows the layout structure only — shared
// links never expose live provider data or account details.
export default async function SharePage({ params }: { params: { token: string } }) {
  let dashboard: Awaited<ReturnType<typeof getSharedDashboard>>;
  try {
    dashboard = await getSharedDashboard(params.token);
  } catch {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="text-center">
          <h1 className="text-xl font-semibold">Link unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This shared dashboard link is invalid, disabled, or has expired.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="flex h-14 items-center gap-2 border-b bg-background px-5">
        <LayoutDashboard className="h-5 w-5 text-primary" aria-hidden />
        <span className="font-bold">SocialDash</span>
        <span className="text-sm text-muted-foreground">· shared view (read-only)</span>
      </header>
      <main className="container max-w-5xl py-8">
        <h1 className="text-2xl font-bold">{dashboard.name}</h1>
        {dashboard.description ? (
          <p className="mt-1 text-sm text-muted-foreground">{dashboard.description}</p>
        ) : null}
        <div className="mt-6 grid grid-cols-4 gap-3 md:grid-cols-12">
          {dashboard.widgets.map((widget) => {
            const layout = (widget.layouts as WidgetLayouts).desktop;
            return (
              <div
                key={widget.id}
                className="rounded-lg border bg-card p-4"
                style={{
                  gridColumn: `span ${Math.min(12, layout.w)} / span ${Math.min(12, layout.w)}`,
                  minHeight: layout.h * 40,
                }}
              >
                <p className="text-sm font-medium">{widget.title}</p>
                <p className="mt-1 text-xs capitalize text-muted-foreground">{widget.type} widget</p>
                <p className="mt-4 text-xs text-muted-foreground">
                  Live data is only visible to workspace members.
                </p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
