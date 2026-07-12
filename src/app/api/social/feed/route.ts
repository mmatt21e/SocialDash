import { NextResponse } from "next/server";
import { withAuth, badRequest } from "@/lib/api";
import { feedQuerySchema } from "@/lib/schemas";
import { getFeed } from "@/server/services/social";

export const GET = withAuth(async (req, { userId }) => {
  const url = new URL(req.url);
  const parsed = feedQuerySchema.safeParse({
    accountIds: url.searchParams.get("accountIds")?.split(",").filter(Boolean) ?? [],
    keyword: url.searchParams.get("keyword") || undefined,
    types: url.searchParams.get("types")?.split(",").filter(Boolean) || undefined,
    since: url.searchParams.get("since") || undefined,
    until: url.searchParams.get("until") || undefined,
    cursor: url.searchParams.get("cursor") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  });
  if (!parsed.success) throw badRequest("Invalid feed query", parsed.error.flatten());
  return NextResponse.json(await getFeed(userId, parsed.data));
});
