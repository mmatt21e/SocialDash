import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { updateWidgetSchema } from "@/lib/schemas";
import { deleteWidget, updateWidget } from "@/server/services/widgets";

type Params = { id: string };

export const PATCH = withAuth<Params>(async (req, { userId, params }) => {
  const patch = await parseBody(req, updateWidgetSchema);
  return NextResponse.json(await updateWidget(userId, params.id, patch));
});

export const DELETE = withAuth<Params>(async (_req, { userId, params }) => {
  // Returns a snapshot so the client can offer undo (restore = re-add).
  return NextResponse.json(await deleteWidget(userId, params.id));
});
