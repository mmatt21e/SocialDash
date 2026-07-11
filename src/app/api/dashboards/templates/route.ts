import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { listTemplates } from "@/server/services/dashboards";

export const GET = withAuth(async () => {
  return NextResponse.json({ templates: listTemplates() });
});
