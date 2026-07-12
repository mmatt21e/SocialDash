import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { listAccounts } from "@/server/services/accounts";

export const GET = withAuth(async (_req, { userId }) => {
  return NextResponse.json({ accounts: await listAccounts(userId) });
});
