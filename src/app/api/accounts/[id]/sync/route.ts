import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { triggerManualSync } from "@/server/services/accounts";

export const POST = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  return NextResponse.json(await triggerManualSync(userId, params.id));
});
