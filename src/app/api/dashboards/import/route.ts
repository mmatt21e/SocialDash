import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { dashboardExportSchema } from "@/lib/schemas";
import { importDashboard } from "@/server/services/dashboards";

export const POST = withAuth(async (req, { userId }) => {
  const data = await parseBody(req, dashboardExportSchema);
  const dashboard = await importDashboard(userId, data);
  return NextResponse.json(dashboard, { status: 201 });
});
