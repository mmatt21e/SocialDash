import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { createWidgetSchema } from "@/lib/schemas";
import { addWidget } from "@/server/services/widgets";

export const POST = withAuth<{ id: string }>(async (req, { userId, params }) => {
  const input = await parseBody(req, createWidgetSchema);
  const widget = await addWidget(userId, params.id, input);
  return NextResponse.json(widget, { status: 201 });
});
