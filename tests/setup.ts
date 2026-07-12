import { applyTestEnv } from "./helpers/env";

// Runs before each test file, before application modules are imported —
// ensures prisma/env pick up the test database.
applyTestEnv();
