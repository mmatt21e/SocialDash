import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { duplicateDashboard } from "@/server/services/dashboards";

export const POST = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  const copy = await duplicateDashboard(userId, params.id);
  return NextResponse.json(copy, { status: 201 });
});
