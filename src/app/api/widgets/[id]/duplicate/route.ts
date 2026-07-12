import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { duplicateWidget } from "@/server/services/widgets";

export const POST = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  const widget = await duplicateWidget(userId, params.id);
  return NextResponse.json(widget, { status: 201 });
});
