import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { createDashboardSchema } from "@/lib/schemas";
import { createDashboard, listDashboards } from "@/server/services/dashboards";

export const GET = withAuth(async (_req, { userId }) => {
  return NextResponse.json({ dashboards: await listDashboards(userId) });
});

export const POST = withAuth(async (req, { userId }) => {
  const body = await parseBody(req, createDashboardSchema);
  const dashboard = await createDashboard(userId, body);
  return NextResponse.json(dashboard, { status: 201 });
});
