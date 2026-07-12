import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { beginOAuthConnect } from "@/server/services/accounts";

// Starts the OAuth flow: creates a single-use server-side state and redirects
// the browser to the provider's authorization page.
export const GET = withAuth<{ providerId: string }>(async (_req, { userId, params }) => {
  const { url } = await beginOAuthConnect(userId, params.providerId);
  return NextResponse.redirect(url);
});
