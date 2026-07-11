import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { resetDashboard } from "@/server/services/dashboards";

export const POST = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  return NextResponse.json(await resetDashboard(userId, params.id));
});
