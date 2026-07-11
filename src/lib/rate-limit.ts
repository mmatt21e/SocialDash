import { cache } from "@/lib/cache";
import { tooManyRequests } from "@/lib/errors";

/**
 * Fixed-window rate limiter backed by the cache layer.
 * Throws ApiError(429) when the limit is exceeded.
 */
export async function enforceRateLimit(opts: {
  key: string; // e.g. `auth:register:${ip}`
  limit: number;
  windowSeconds: number;
}): Promise<void> {
  const count = await cache.incrWithTtl(`ratelimit:${opts.key}`, opts.windowSeconds);
  if (count > opts.limit) throw tooManyRequests();
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "unknown";
}
