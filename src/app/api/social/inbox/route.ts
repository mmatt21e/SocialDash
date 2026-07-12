import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, badRequest, parseBody } from "@/lib/api";
import { getInbox, updateConversation } from "@/server/services/social";

const querySchema = z.object({
  accountIds: z.array(z.string().max(64)).min(1).max(20),
  unreadOnly: z.coerce.boolean().optional(),
  status: z.enum(["OPEN", "RESOLVED", "SNOOZED"]).optional(),
});

export const GET = withAuth(async (req, { userId }) => {
  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    accountIds: url.searchParams.get("accountIds")?.split(",").filter(Boolean) ?? [],
    unreadOnly: url.searchParams.get("unreadOnly") || undefined,
    status: url.searchParams.get("status") || undefined,
  });
  if (!parsed.success) throw badRequest("Invalid inbox query", parsed.error.flatten());
  return NextResponse.json(await getInbox(userId, parsed.data));
});

const patchSchema = z.object({
  conversationId: z.string().max(64),
  status: z.enum(["OPEN", "RESOLVED", "SNOOZED"]).optional(),
  snoozedUntil: z.coerce.date().nullable().optional(),
});

export const PATCH = withAuth(async (req, { userId }) => {
  const body = await parseBody(req, patchSchema);
  const updated = await updateConversation(userId, body.conversationId, {
    status: body.status,
    snoozedUntil: body.snoozedUntil,
  });
  return NextResponse.json({ conversation: updated });
});
