import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, badRequest, parseBody } from "@/lib/api";
import { getNotifications, markNotificationsRead } from "@/server/services/social";

const querySchema = z.object({
  accountIds: z.array(z.string().max(64)).min(1).max(20),
  kinds: z.array(z.string().max(30)).optional(),
  unreadOnly: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = withAuth(async (req, { userId }) => {
  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    accountIds: url.searchParams.get("accountIds")?.split(",").filter(Boolean) ?? [],
    kinds: url.searchParams.get("kinds")?.split(",").filter(Boolean) || undefined,
    unreadOnly: url.searchParams.get("unreadOnly") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  });
  if (!parsed.success) throw badRequest("Invalid query", parsed.error.flatten());
  return NextResponse.json(await getNotifications(userId, parsed.data));
});

const markReadSchema = z.object({ ids: z.array(z.string().max(64)).min(1).max(200) });

export const POST = withAuth(async (req, { userId }) => {
  const { ids } = await parseBody(req, markReadSchema);
  return NextResponse.json(await markNotificationsRead(userId, ids));
});
