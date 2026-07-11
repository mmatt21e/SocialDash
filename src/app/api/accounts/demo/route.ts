import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, parseBody } from "@/lib/api";
import { DEMO_ACCOUNT_FIXTURES } from "@/server/providers/demo/data";
import { connectDemoAccounts } from "@/server/services/accounts";

export const GET = withAuth(async () => {
  return NextResponse.json({
    demoMode: process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1",
    available: DEMO_ACCOUNT_FIXTURES.map((f) => ({
      externalId: f.externalId,
      platform: f.platform,
      displayName: f.displayName,
      handle: f.handle,
    })),
  });
});

const connectSchema = z.object({
  externalIds: z.array(z.string().max(100)).min(1).max(20),
});

export const POST = withAuth(async (req, { userId }) => {
  const { externalIds } = await parseBody(req, connectSchema);
  const accountIds = await connectDemoAccounts(userId, externalIds);
  return NextResponse.json({ accountIds }, { status: 201 });
});
