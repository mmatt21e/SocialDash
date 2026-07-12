import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { toggleSavedPost } from "@/server/services/social";

export const POST = withAuth<{ id: string }>(async (_req, { userId, params }) => {
  return NextResponse.json(await toggleSavedPost(userId, params.id));
});
