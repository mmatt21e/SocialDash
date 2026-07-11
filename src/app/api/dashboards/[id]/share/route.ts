import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, parseBody } from "@/lib/api";
import { createShareLink, revokeShareLinks } from "@/server/services/dashboards";

const shareSchema = z.object({ expiresInDays: z.number().int().min(1).max(365).optional() });

export const POST = withAuth<{ id: string }>(async (req, { userId, params }) => {
  const { expiresInDays } = await parseBody(req, shareSchema);
  const { token } = await createShareLink(userId, params.id, expiresInDays);
  return NextResponse.json({ url: `/share/${token}` }, { status: 201 });
});

export const DELETE = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  await revokeShareLinks(userId, params.id);
  return NextResponse.json({ ok: true });
});
