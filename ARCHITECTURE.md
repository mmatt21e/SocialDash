# Architecture

## Overview

SocialDash is a Next.js 14 (app router) application with clearly separated layers.
The rule that shapes everything: **provider-specific data never crosses the adapter
boundary, and authorization happens in the service layer on every call.**

```
Browser (React)
  ├─ pages & components (src/app, src/components)
  ├─ TanStack Query (server state) + Zustand (editor state)
  └─ fetch → /api/* (JSON, consistent error envelope)

API routes (src/app/api/**)            ── validation (Zod) + auth wrapper
  └─ Services (src/server/services)    ── authorization + business logic
       ├─ Prisma (PostgreSQL)          ── normalized persistence
       ├─ Cache (Redis | in-memory)    ── caching, locks, rate limits, OAuth state
       └─ Sync layer (src/server/sync) ── pulls provider data into the store
            └─ Provider adapters (src/server/providers/*)
                 └─ Official platform APIs (or the demo generator)
```

## Module boundaries

| Layer | Location | May import |
| --- | --- | --- |
| UI components | `src/components`, `src/app/(app|auth|share)` | client libs, `lib/client`, `lib/schemas`, `lib/providers-meta` |
| API routes | `src/app/api` | `lib/api`, `lib/schemas`, services |
| Services | `src/server/services` | prisma, `lib/errors`, `lib/crypto`, `lib/cache`, sync, providers |
| Sync | `src/server/sync` | prisma, cache, provider registry |
| Providers | `src/server/providers` | `providers/types`, credentials store, prisma (own account rows) |
| Shared validation | `src/lib/schemas.ts` | zod only (safe for client & server) |

`src/lib/errors.ts` holds the `ApiError` type so services never import the HTTP or
auth layers. `src/lib/api.ts` adds the route-side wrappers (`withAuth`,
`withRequest`), request-id correlation and the error envelope
`{ error: { code, message, details?, requestId } }`.

## Authentication

Auth.js v5 with a Prisma adapter. Credentials sign-in verifies bcrypt hashes; JWT
session strategy keeps per-request DB reads out of the hot path; the session cookie
is httpOnly/SameSite=Lax/Secure. SSO providers (Google, Microsoft Entra ID) are
registered only when configured. Registration and first SSO sign-in run the same
bootstrap: create a personal organization (role OWNER) and a default dashboard.
`src/middleware.ts` is only a cheap redirect gate — every API route and server
component re-checks the session.

## Authorization & tenancy

All domain data hangs off `Organization`. `requireMembership(userId, orgId,
minRole)` is called by every service function before touching data; role ranks are
OWNER > ADMIN > MANAGER > CONTENT_CREATOR = SUPPORT_AGENT > ANALYST > READ_ONLY.
Widgets can only bind connected accounts of the *same* organization; social reads
verify every requested account id against the caller's memberships. Share links
expose stored layout structure only — never provider data or account references.

## Provider adapters

`SocialProvider` (src/server/providers/types.ts) defines the full contract:
authorization URL, code exchange, token refresh/revocation, profile, feed,
notifications, optional messages/analytics/createPost. Adapters convert platform
payloads into normalized models (`NormalizedPost`, `NormalizedNotification`, …) and
signal failures with typed `ProviderError`s (`auth_expired`, `rate_limited`,
`unavailable`, …) that the sync layer maps to account status and backoff behavior.
The registry (`registry.ts`) is the only place adapters are wired up.

The demo provider generates deterministic data from a seeded PRNG keyed by account,
so repeated syncs produce identical external ids — exercising the same dedupe path
real providers use. Demo media/avatars are inline SVG data URIs (no network).

## Sync & caching

`syncAccount(accountId)` is the single choke point for provider traffic:

1. Skip if data is fresher than `maxAgeSec` (default 5 min) — unless forced.
2. Exponential backoff after failed jobs (2^attempts minutes, capped).
3. Acquire `sync:<accountId>` lock in the cache layer (Redis `SET NX` in
   production, in-memory otherwise) so concurrent requests/workers never double-sync.
4. Pull profile/feed/notifications/messages/analytics and **upsert by
   `(connectedAccountId, externalId)`** — dedupe is a database constraint, not a
   convention. User state (e.g. notification read flags) is preserved on update.
5. Record a `SyncJob` row and update `lastSyncAt` / `lastSyncError` / status.

Widgets never call providers. Read services (`services/social.ts`) call
`ensureFresh()` then query the normalized tables, so any number of widgets over the
same account cost one sync. Responses carry per-account sync metadata
(`lastSyncAt`, `isStale`, `syncError`) that the widget chrome renders as
stale/error indicators. Phase 2 moves scheduled refresh into a BullMQ worker; the
lock/dedupe semantics already support multiple workers.

## Dashboard & widget framework

Widgets store per-breakpoint placements (`layouts: {desktop, tablet, mobile}`)
matching grid columns 12/8/4. The editor (react-grid-layout, custom breakpoint
names) converts widget rows ⇄ RGL layouts, pushes undo snapshots, and persists
changes through a debounced bulk `PUT /api/dashboards/:id/layout`. Minimize swaps
in a 1-row layout and stashes the original in widget config for restore. Widget
deletion returns a snapshot that the undo toast re-posts. Adding a widget type =
component + renderer case + (optionally) default size and library entry — the
grid, chrome, persistence and settings pipeline are shared.

Client state is split deliberately: TanStack Query owns server data (query keys
derived from account ids + filters so equal widgets share cache entries); Zustand
owns ephemeral editor state (edit mode, save status, undo/redo stacks, maximized
widget).

## Observability

Structured single-line JSON logs with defensive redaction of sensitive keys
(`lib/logger.ts`); request ids accepted/propagated via `x-request-id`;
`/api/health` reports database and cache health (used by Docker healthchecks and
e2e); sync jobs are queryable per account. Audit events (`lib/audit.ts`) are
fire-and-forget writes that never break the audited operation.
