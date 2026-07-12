import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { exportDashboard } from "@/server/services/dashboards";

export const GET = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  const data = await exportDashboard(userId, params.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="dashboard-${params.id}.json"`,
    },
  });
});
