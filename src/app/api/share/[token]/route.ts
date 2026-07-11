import { NextResponse } from "next/server";
import { withRequest } from "@/lib/api";
import { enforceRateLimit, clientIp } from "@/lib/rate-limit";
import { getSharedDashboard } from "@/server/services/dashboards";

// Public read-only endpoint for shared dashboards. Returns layout structure
// only — no live provider data and no account details.
export const GET = withRequest<{ token: string }>(async (req, { params }) => {
  await enforceRateLimit({ key: `share:${clientIp(req)}`, limit: 60, windowSeconds: 60 });
  return NextResponse.json(await getSharedDashboard(params.token));
});
