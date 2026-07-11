import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { disconnectAccount } from "@/server/services/accounts";

export const DELETE = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  await disconnectAccount(userId, params.id);
  return NextResponse.json({ ok: true });
});
