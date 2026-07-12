import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { updateDashboardSchema } from "@/lib/schemas";
import {
  deleteDashboard,
  getDashboardWithWidgets,
  updateDashboard,
} from "@/server/services/dashboards";

type Params = { id: string };

export const GET = withAuth<Params>(async (_req, { userId, params }) => {
  return NextResponse.json(await getDashboardWithWidgets(userId, params.id));
});

export const PATCH = withAuth<Params>(async (req, { userId, params }) => {
  const patch = await parseBody(req, updateDashboardSchema);
  return NextResponse.json(await updateDashboard(userId, params.id, patch));
});

export const DELETE = withAuth<Params>(async (_req, { userId, params }) => {
  await deleteDashboard(userId, params.id);
  return NextResponse.json({ ok: true });
});
