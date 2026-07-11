import Redis from "ioredis";
import { logger } from "@/lib/logger";

// Cache + coordination layer. Uses Redis when REDIS_URL is set; otherwise a
// per-process in-memory fallback so development and demo mode work without
// extra services. Both back the same interface so callers never branch.

interface CacheDriver {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  /** Set key only if absent (lock acquisition). Returns true when acquired. */
  acquireLock(key: string, ttlSeconds: number): Promise<boolean>;
  releaseLock(key: string): Promise<void>;
  incrWithTtl(key: string, ttlSeconds: number): Promise<number>;
  ping(): Promise<boolean>;
}

class MemoryDriver implements CacheDriver {
  private store = new Map<string, { value: string; expiresAt: number }>();

  private sweep(key: string) {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt < Date.now()) this.store.delete(key);
  }

  async get(key: string) {
    this.sweep(key);
    return this.store.get(key)?.value ?? null;
  }
  async set(key: string, value: string, ttlSeconds: number) {
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
  async del(key: string) {
    this.store.delete(key);
  }
  async acquireLock(key: string, ttlSeconds: number) {
    this.sweep(key);
    if (this.store.has(key)) return false;
    await this.set(key, "1", ttlSeconds);
    return true;
  }
  async releaseLock(key: string) {
    this.store.delete(key);
  }
  async incrWithTtl(key: string, ttlSeconds: number) {
    this.sweep(key);
    const current = Number(this.store.get(key)?.value ?? "0") + 1;
    const expiresAt = this.store.get(key)?.expiresAt ?? Date.now() + ttlSeconds * 1000;
    this.store.set(key, { value: String(current), expiresAt });
    return current;
  }
  async ping() {
    return true;
  }
}

class RedisDriver implements CacheDriver {
  constructor(private redis: Redis) {}

  async get(key: string) {
    return this.redis.get(key);
  }
  async set(key: string, value: string, ttlSeconds: number) {
    await this.redis.set(key, value, "EX", ttlSeconds);
  }
  async del(key: string) {
    await this.redis.del(key);
  }
  async acquireLock(key: string, ttlSeconds: number) {
    const result = await this.redis.set(key, "1", "EX", ttlSeconds, "NX");
    return result === "OK";
  }
  async releaseLock(key: string) {
    await this.redis.del(key);
  }
  async incrWithTtl(key: string, ttlSeconds: number) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, ttlSeconds);
    return count;
  }
  async ping() {
    try {
      return (await this.redis.ping()) === "PONG";
    } catch {
      return false;
    }
  }
}

const globalForCache = globalThis as unknown as { cacheDriver?: CacheDriver };

function createDriver(): CacheDriver {
  const url = process.env.REDIS_URL;
  if (!url) {
    logger.info("cache: REDIS_URL not set, using in-memory driver");
    return new MemoryDriver();
  }
  const redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
  redis.on("error", (err) => logger.warn("cache: redis error", { error: err.message }));
  return new RedisDriver(redis);
}

export const cache: CacheDriver = (globalForCache.cacheDriver ??= createDriver());

export const usingRedis = Boolean(process.env.REDIS_URL);

export async function cachedJson<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<{ data: T; fromCache: boolean }> {
  const hit = await cache.get(key);
  if (hit !== null) {
    try {
      return { data: JSON.parse(hit) as T, fromCache: true };
    } catch {
      await cache.del(key);
    }
  }
  const data = await loader();
  await cache.set(key, JSON.stringify(data), ttlSeconds);
  return { data, fromCache: false };
}
