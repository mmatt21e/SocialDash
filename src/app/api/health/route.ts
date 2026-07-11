import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cache, usingRedis } from "@/lib/cache";

// Liveness + dependency health. Used by Docker healthchecks and Playwright.
export async function GET() {
  const checks: Record<string, { ok: boolean; detail?: string }> = {};

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = { ok: true };
  } catch (error) {
    checks.database = { ok: false, detail: error instanceof Error ? error.message : "failed" };
  }

  checks.cache = {
    ok: await cache.ping(),
    detail: usingRedis ? "redis" : "in-memory fallback",
  };

  const healthy = Object.values(checks).every((c) => c.ok);
  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", checks, time: new Date().toISOString() },
    { status: healthy ? 200 : 503 },
  );
}
