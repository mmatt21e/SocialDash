import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { getScheduledPosts } from "@/server/services/social";

export const GET = withAuth(async (_req, { userId }) => {
  return NextResponse.json(await getScheduledPosts(userId));
});
