import { NextResponse } from "next/server";
import { withAuth, badRequest } from "@/lib/api";
import { completeOAuthConnect } from "@/server/services/accounts";

export const GET = withAuth<{ providerId: string }>(async (req, { userId, params }) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";

  if (error) {
    return NextResponse.redirect(`${appUrl}/accounts?error=${encodeURIComponent(error)}`);
  }
  if (!code || !state) throw badRequest("Missing code or state");

  await completeOAuthConnect({ userId, providerId: params.providerId, code, state });
  return NextResponse.redirect(`${appUrl}/accounts?connected=1`);
});
