# Database

PostgreSQL via Prisma. The authoritative schema is `prisma/schema.prisma`;
migrations live in `prisma/migrations`.

## Tenancy model

```
User ──< OrganizationMember >── Organization
                                   │
        ┌──────────────┬───────────┼─────────────┬──────────────┐
  ConnectedAccount   Dashboard  ScheduledPost  MonitoringRule  AuditEvent…
        │                │
  OAuthCredential      Widget ──(optional)── ConnectedAccount
  SocialProfile
  SocialPost / SocialComment / SocialConversation+SocialMessage /
  SocialNotification / SocialMetric        (normalized provider data)
```

- Every user gets a personal organization at registration (role OWNER); teams are
  additional organizations (UI in a later phase, model complete now).
- **Isolation invariant:** all queries in the service layer are scoped through the
  caller's memberships. `organizationId` foreign keys + service checks are the
  enforcement mechanism; tests assert it.

## Entity groups

- **Identity/auth:** `User`, `AuthAccount` (SSO logins), `UserSession`,
  `VerificationToken` (Auth.js compatible; JWT sessions are used at runtime, the
  session table supports device/login history features later).
- **Tenancy:** `Organization`, `OrganizationMember` (enum `OrgRole` with 7 roles).
- **Connections:** `ConnectedAccount` (status enum, scopes, sync state, provider
  metadata), `OAuthCredential` (AES-256-GCM encrypted tokens, 1:1),
  `SocialProfile` (1:1 latest profile snapshot).
- **Normalized content:** `SocialPost`, `SocialComment`, `SocialConversation`,
  `SocialMessage`, `SocialNotification`, `SocialMetric` (daily points). All keep
  the raw provider id (`externalId`) and optional `raw` JSON needed for sync;
  provider-shaped data stops here.
- **Dashboards:** `Dashboard` (default flag, sort order, template key),
  `Widget` (type, optional provider/account binding, per-breakpoint `layouts`
  JSON, min sizes, minimized/locked, density enum, refresh interval, `config`
  JSON), `DashboardVersion` (snapshots, pruned to 10), `DashboardShare`
  (sha256-hashed token, enabled flag, expiry).
- **Content ops:** `PostDraft`, `ScheduledPost` (+ status enum incl. FAILED),
  `ScheduledPostTarget` (per-account fan-out), `ApprovalRequest`.
- **Work:** `MonitoringRule`/`MonitoringResult` (sentiment stored as an estimate),
  `SavedPost`, `BookmarkFolder`, `InternalNote`, `Task`, `AppNotification`.
- **Ops:** `AuditEvent`, `SyncJob`, `ProviderRateLimit`.

## Keys, constraints & indexes (highlights)

- Dedupe constraints: `@@unique([connectedAccountId, externalId])` on posts,
  comments, conversations, notifications; `(conversationId, externalId)` on
  messages; `(connectedAccountId, metric, date)` on metrics;
  `(organizationId, providerId, externalId)` on connected accounts (same platform
  account can't be linked twice per org, but can exist in different orgs).
- Hot-path indexes: feed reads `(connectedAccountId, publishedAt DESC)`;
  notifications `(connectedAccountId, occurredAt DESC)`; dashboards
  `(organizationId, sortOrder)`; audit `(organizationId, createdAt DESC)`;
  app notifications `(userId, isRead, createdAt DESC)`.
- Cascade behavior: deleting an organization removes everything under it;
  deleting a `ConnectedAccount` removes credentials and all synced content;
  deleting a `Dashboard` removes widgets/versions/shares. Deliberate `SetNull`:
  widget→account (widget survives disconnect and shows "no account"), task
  assignee, audit actor.

## Migrations & seed

```bash
npx prisma migrate dev      # development (creates migration files)
npx prisma migrate deploy   # production (applies committed migrations)
npx prisma db seed          # demo user + demo accounts + sample data
```

The seed is idempotent and demo-mode oriented; it is optional in production
(`SEED_DEMO_DATA=false` in docker-compose).

## Retention

Normalized content grows with sync frequency. Current pruning: dashboard versions
(keep 10). Planned (admin phase): configurable retention for posts/notifications/
metrics/audit events per organization, plus cleanup of finished `SyncJob` rows.
