import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { withRequest, badRequest } from "@/lib/api";
import { enforceRateLimit, clientIp } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { ensureUserBootstrapped } from "@/server/services/users";

// One-click demo: provisions (or reuses) a shared demo user with a known
// password. Only enabled when DEMO_MODE=true; the account is flagged isDemo
// and only ever sees generated sample data.
const DEMO_EMAIL = "demo@socialdash.local";
const DEMO_PASSWORD = "demo-password-123";

export const POST = withRequest(async (req) => {
  if (process.env.DEMO_MODE !== "true" && process.env.DEMO_MODE !== "1") {
    throw badRequest("Demo mode is disabled");
  }
  await enforceRateLimit({ key: `demo-login:${clientIp(req)}`, limit: 20, windowSeconds: 3600 });

  let user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: DEMO_EMAIL,
        name: "Demo User",
        passwordHash: await hash(DEMO_PASSWORD, 12),
        isDemo: true,
      },
    });
  }
  await ensureUserBootstrapped(user.id);
  return NextResponse.json({ ok: true });
});
