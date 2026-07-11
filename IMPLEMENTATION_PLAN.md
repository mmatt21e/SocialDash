# Implementation Plan

The repository started empty, so the plan below covers the full product. Phase 1 is
implemented in this codebase; later phases build on the same architecture without
rewriting it (the data model, provider contract and widget framework already account
for them).

## Phase 1 — Functional vertical slice ✅ (this release)

**Goal:** a user can register, build responsive multi-dashboard layouts of real
widgets, and see normalized social data without any third-party credentials.

- Next.js 14 (app router) + strict TypeScript + Tailwind + shadcn-style UI kit
- PostgreSQL + Prisma with the **complete** data model (including collaboration,
  scheduling, monitoring and audit entities used by later phases)
- Auth.js v5: credentials + optional Google/Microsoft SSO, registration, personal
  organization bootstrap
- Provider adapter architecture (`SocialProvider` interface, registry, normalized
  models, typed provider errors)
- Demo provider: deterministic generator for accounts/posts/notifications/
  conversations/analytics/scheduled posts; zero network access
- Mastodon adapter: real OAuth (server-side state) + feed/notifications/profile/
  publish endpoints (needs a live instance + app credentials to exercise)
- Sync layer: per-account locks, dedupe by external id, backoff after failures,
  sync job history, stale indicators; widgets share normalized data
- Dashboard editor: react-grid-layout with independent desktop/tablet/mobile
  layouts, drag/resize/snap, minimize/maximize/lock/duplicate/rename/delete with
  undo toast, density modes, per-widget refresh, debounced autosave, layout
  undo/redo, dashboard switcher, fullscreen
- Dashboard management: templates (7), duplicate, default, export/import JSON,
  share links (hashed tokens, expiry, revocation), reset, version snapshots
- Widgets: feed, notifications, analytics, unified inbox, content calendar
  (+ library stubs for composer/monitoring/trending/bookmarks/notes/rss/link)
- Connected accounts page with status/scopes/expiry/sync errors + demo connect
- Docker Compose (Postgres, Redis, migrate+seed job, app), health endpoint
- Tests: unit (crypto, demo data, schemas, templates), DB-backed integration
  (authz, tenant isolation, sync dedupe/lock/failure), Playwright e2e
  (sign-up → widgets lifecycle, persistence, mobile nav)

## Phase 2 — Publishing pipeline

- Post composer widget + full-page composer: multi-platform drafts, per-platform
  overrides and previews, character limits, media upload (S3-compatible storage),
  link previews, validation, explicit confirm-before-publish
- Scheduling worker (BullMQ on the existing Redis): publish at time, retries,
  failure notifications; approval workflow (`ApprovalRequest` is already modeled)
- Full-page calendar with drag-to-reschedule
- `createPost` implementations for providers that permit it (Mastodon first)

## Phase 3 — Collaboration & teams

- Organization management UI: invitations, role assignment (roles/authorization
  primitives already enforced server-side), account- and dashboard-level permissions
- Conversation assignment, internal notes UI, activity log views
- Dashboard version restore UI (snapshots already recorded)

## Phase 4 — Inbox, search & notification center

- Full-page unified inbox: filters, tags, assignment, snooze, reply where
  platforms permit
- Global search across normalized posts/messages/notifications/notes (Postgres
  full-text first, pluggable engine later)
- In-app notification center (`AppNotification` modeled) + email digests,
  browser notifications, quiet hours

## Phase 5 — Monitoring, trends & analytics depth

- Monitoring rules engine over provider search APIs (platforms that permit it),
  sentiment estimation (clearly labeled as automated), trending topics widget
- Cross-platform analytics comparisons, date-vs-date deltas, CSV export
- Bookmarks folders, notes & tasks widgets, RSS/link widgets

## Phase 6 — Additional real providers

Priority order based on accessibility: Bluesky (open), Reddit (free registration),
YouTube (free quota), then approval-gated Meta platforms / LinkedIn / TikTok / X.
Each provider = one adapter module + registry entry + metadata (see
PROVIDER_INTEGRATIONS.md).

## Phase 7 — Administration & observability

- Admin area: user/org management, provider health, job queues, failed syncs,
  rate-limit dashboards, feature flags, usage stats, suspension, retention controls
- Metrics endpoint (Prometheus), tracing, webhook receivers for providers that
  support them (dedupe already guaranteed by external-id upserts)

## Standing constraints

- Never bypass platform terms: official APIs only, no scraping, no iframe tricks
- Features gated on platform approval stay clearly marked in UI and docs
- Provider-specific models never leak past the adapter boundary
