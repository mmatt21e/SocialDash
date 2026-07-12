# Testing

## Layers

| Layer | Tool | Location | Needs |
| --- | --- | --- | --- |
| Unit | Vitest | `tests/unit/` | nothing |
| Integration (services, authz, sync) | Vitest | `tests/integration/` | PostgreSQL |
| End-to-end | Playwright | `e2e/` | PostgreSQL + built app |

Provider calls in tests always go through the demo provider (deterministic mock);
no test contacts an external platform.

## Running

```bash
npm test               # unit + integration
npm run test:e2e       # Playwright (starts `npm run start` if nothing on :3000)
```

### Database for integration tests

Tests run against a **separate database**: `TEST_DATABASE_URL` if set, otherwise
`DATABASE_URL` with `_test` appended to the database name. The Vitest global setup
pushes the Prisma schema automatically; tables are truncated between test files.
Create the empty database once: `createdb socialdash_test`.

### E2E notes

- Playwright downloads its own browsers by default (`npx playwright install`).
  To use a preinstalled/system Chromium instead, set
  `PW_CHROMIUM_PATH=/path/to/chrome` (wired in `playwright.config.ts`).
- Set `E2E_BASE_URL` to test an already-running instance; otherwise the config
  boots `npm run start` (run `npm run build` first) and waits on `/api/health`.
- Projects: `desktop` (Chrome) and `mobile` (Pixel 7); mobile-only/desktop-only
  specs skip themselves on the other project.

## What is covered

- **Unit:** AES-GCM round-trip/tampering, share-token hashing; demo generator
  determinism, normalization invariants, no-external-media guarantee, analytics
  ranges; dashboard import/export schema (bad kind/version/type/layout/oversized
  config rejected); widget schema bounds; template layout bounds per breakpoint.
- **Integration:** registration bootstrap (org + default dashboard), duplicate
  email rejection; cross-tenant 403s for dashboard read/update/duplicate/export/
  delete and widget create/update/delete; account listing isolation; social reads
  rejected for foreign accounts; cross-org widget→account binding rejected;
  widget lifecycle incl. undo snapshot; export/import round-trip (bindings
  stripped); share tokens (invalid token 404, no config/account leakage); sync
  dedupe across repeated syncs, freshness skip, concurrent-lock behavior, job
  recording, read-state preservation, **provider-failure path** (account marked
  errored, cached data still served with error metadata), metric aggregation.
- **E2E:** sign-up → default dashboard → connect demo accounts → add feed widget
  → demo posts render → minimize/restore → maximize/escape → delete + undo →
  edit mode/undo visibility; dashboard persistence across sign-out/sign-in;
  unauthenticated redirects (desktop + mobile); mobile nav drawer via demo login.

## Failure conditions exercised

Expired/revoked auth → typed `ProviderError` → account status (`EXPIRED`/
`REVOKED`/`ERROR`) with UI warnings; provider unavailable → stale data served, not
a crash; duplicate provider events → idempotent upserts (tested); invalid imports →
400 with details; unauthorized org access → 403 (tested); rate limits → 429
envelope. Scheduled-post failure states are represented in demo data and shown in
the calendar widget; the publishing worker's own failure handling arrives with
Phase 2.
