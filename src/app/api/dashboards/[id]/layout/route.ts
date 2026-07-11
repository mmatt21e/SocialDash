import { NextResponse } from "next/server";
import { withAuth, parseBody } from "@/lib/api";
import { bulkLayoutSchema } from "@/lib/schemas";
import { applyBulkLayout } from "@/server/services/dashboards";

export const PUT = withAuth<{ id: string }>(async (req, { userId, params }) => {
  const { layouts } = await parseBody(req, bulkLayoutSchema);
  const result = await applyBulkLayout(userId, params.id, layouts);
  return NextResponse.json(result);
});
