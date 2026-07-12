import { readFileSync, existsSync } from "fs";
import path from "path";

/** Minimal .env loader (no dotenv dependency). Does not override existing vars. */
export function loadDotEnv(): void {
  const file = path.resolve(process.cwd(), ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && process.env[match[1]!] === undefined) {
      process.env[match[1]!] = match[2]!.replace(/^"(.*)"$/, "$1");
    }
  }
}

/** The DATABASE_URL tests run against: TEST_DATABASE_URL or "<db>_test". */
export function testDatabaseUrl(): string {
  loadDotEnv();
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL or TEST_DATABASE_URL must be set for tests");
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, "")}_test`;
  return url.toString();
}

export function applyTestEnv(): void {
  process.env.DATABASE_URL = testDatabaseUrl();
  process.env.AUTH_SECRET ??= "test-secret-test-secret-test";
  process.env.TOKEN_ENCRYPTION_KEY ??= "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktdGVzdCE=";
  process.env.DEMO_MODE = "true";
  delete process.env.REDIS_URL; // in-memory cache driver for deterministic tests
}
