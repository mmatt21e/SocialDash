import { NextResponse } from "next/server";
import { z } from "zod";
import { withRequest, parseBody } from "@/lib/api";
import { enforceRateLimit, clientIp } from "@/lib/rate-limit";
import { registerUser } from "@/server/services/users";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().email().max(254),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128),
});

export const POST = withRequest(async (req) => {
  const ip = clientIp(req);
  await enforceRateLimit({ key: `register:${ip}`, limit: 10, windowSeconds: 3600 });
  const body = await parseBody(req, registerSchema);
  const user = await registerUser({ ...body, ipAddress: ip });
  return NextResponse.json(user, { status: 201 });
});
