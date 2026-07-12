import { execSync } from "child_process";
import { testDatabaseUrl } from "./helpers/env";

// Runs once before the suite: pushes the Prisma schema to the test database.
export default function globalSetup() {
  const url = testDatabaseUrl();
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
