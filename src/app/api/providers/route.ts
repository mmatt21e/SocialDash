import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { PROVIDERS } from "@/lib/providers-meta";
import { connectableProviders } from "@/server/providers/registry";

export const GET = withAuth(async () => {
  const connectable = new Set(connectableProviders());
  return NextResponse.json({
    providers: PROVIDERS.map((p) => ({ ...p, connectable: connectable.has(p.id) })),
  });
});
