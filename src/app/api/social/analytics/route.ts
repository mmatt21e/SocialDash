import { NextResponse } from "next/server";
import { withAuth, badRequest } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/schemas";
import { getAnalytics } from "@/server/services/social";

export const GET = withAuth(async (req, { userId }) => {
  const url = new URL(req.url);
  const parsed = analyticsQuerySchema.safeParse({
    accountIds: url.searchParams.get("accountIds")?.split(",").filter(Boolean) ?? [],
    metrics: url.searchParams.get("metrics")?.split(",").filter(Boolean) ?? [],
    days: url.searchParams.get("days") || undefined,
  });
  if (!parsed.success) throw badRequest("Invalid analytics query", parsed.error.flatten());
  return NextResponse.json(await getAnalytics(userId, parsed.data));
});
