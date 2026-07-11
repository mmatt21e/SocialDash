# SocialDash

A self-hostable social media dashboard: connect multiple social accounts, then build
personalized, drag-and-drop dashboards of widgets — feeds, notifications, analytics,
a unified inbox and a content calendar — that all read from one normalized,
rate-limit-friendly data layer.

> **Status:** first functional vertical slice. Authentication, multi-dashboard
> management, the responsive grid editor, persisted widgets, the provider adapter
> architecture, a full demo mode, and a Mastodon OAuth adapter are implemented and
> tested. See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for what ships in later
> phases.

## Features

- **Authentication** — email/password (bcrypt), optional Google & Microsoft SSO via
  Auth.js, JWT sessions in httpOnly cookies. One-click demo login when demo mode is on.
- **Multiple dashboards** — create (blank or from 7 built-in templates), rename,
  duplicate, delete, set default, export/import as JSON, read-only share links with
  expiry, reset to template, automatic version snapshots.
- **Widget grid** — drag, resize, snap-to-grid via react-grid-layout with **separate
  desktop / tablet / mobile layouts**, minimize/restore, temporary maximize, lock
  position, duplicate, rename, delete with undo, per-widget density
  (compact/comfortable/detailed), per-widget refresh interval, manual refresh,
  debounced autosave with a live save indicator, and layout undo/redo.
- **Widgets** — Feed (keyword/type filters, save posts, open original), Notifications
  (kind filters, read state, priority), Analytics (recharts, selectable metrics and
  date ranges), Unified Inbox (conversations, resolve), Content Calendar
  (list + week view of scheduled/draft/failed/published posts). Composer, monitoring,
  trending, bookmarks, notes, RSS and link widgets are stubbed in the library and
  marked "soon".
- **Connected accounts** — connect many accounts across platforms (multiple per
  platform), see status, scopes, token expiry, last sync, sync errors; manual sync;
  disconnect with token revocation and data cleanup.
- **Demo mode** — realistic, deterministic sample accounts, posts, comments,
  notifications, messages, analytics and scheduled posts with **zero external
  network access** (all media are inline SVGs). Clearly labeled in the UI.
- **Sync layer** — providers are polled through a locked, deduplicating sync service
  into normalized tables; widgets on the same account share data; stale-data and
  error indicators; exponential backoff after failures; sync job history.
- **Security** — AES-256-GCM encrypted OAuth tokens, server-side-only token handling,
  OAuth `state` validation (single-use, server-stored), org-scoped authorization on
  every server operation, strict Zod input validation, CSP and security headers, rate
  limiting, audit log, secret redaction in logs. See [SECURITY.md](SECURITY.md).
- **UI** — light/dark/system theme, responsive app shell, keyboard-accessible
  components (Radix primitives), reduced-motion support, loading/empty/error/stale
  states on every widget.

## Supported providers

| Platform | Adapter | Notes |
| --- | --- | --- |
| Demo | ✅ live | Deterministic sample data, no credentials needed |
| Mastodon | ✅ implemented | Real OAuth + REST adapter; needs an app registered on your instance. Not yet exercised against a live instance from this codebase — treat as beta until you've run it against yours |
| Facebook Pages | 🔒 mock only | Requires Meta app review + business verification |
| Instagram Business | 🔒 mock only | Requires professional account + Meta app review |
| X | 🔒 mock only | Meaningful read access requires a **paid** API tier |
| LinkedIn | 🔒 mock only | Requires Marketing Developer Platform approval |
| YouTube | 🔒 mock only | Data API is free; OAuth verification needed for production |
| TikTok | 🔒 mock only | Requires developer app + audit |
| Reddit | 🔒 mock only | Free app registration for personal use; commercial use needs an agreement |
| Bluesky | 🔒 mock only | Open AT Protocol — good candidate for the next real adapter |
| Threads | 🔒 mock only | Requires Meta app + review |

“Mock only” platforms are fully represented by demo accounts (a demo account
simulates a specific platform), so every widget can be exercised without external
approval. Requirements per platform are detailed in
[PROVIDER_INTEGRATIONS.md](PROVIDER_INTEGRATIONS.md) and shown in-app on the
Connected Accounts page.

**No scraping, undocumented APIs, or iframe embedding of social sites is used.**
Social platforms block iframe embedding (CSP/X-Frame-Options); SocialDash renders
everything from official APIs into its own components.

## Quick start — one-command installer

`install.sh` handles the whole lifecycle: on a fresh machine it **installs**
SocialDash (checks prerequisites, clones the code, generates secrets, starts the
Docker stack, runs migrations, waits for health); if an installation already
exists it automatically switches to **update** mode (database backup, pull new
version, rebuild, migrate, restart — your `.env` and data are preserved).

```bash
curl -fsSL https://raw.githubusercontent.com/mmatt21e/SocialDash/main/install.sh | bash
```

or from a checkout: `./install.sh`. Re-running the same command later updates an
existing installation. Other commands: `update`, `status`, `backup`, `logs`,
`uninstall`, `help`. Requirements: git, curl, openssl and Docker with the
compose plugin. See [DEPLOYMENT.md](DEPLOYMENT.md#installer) for configuration
(`SOCIALDASH_HOME`, `SOCIALDASH_REF`, `SOCIALDASH_DEMO`, …).

## Quick start (manual Docker)

```bash
git clone <this-repo> socialdash && cd socialdash
cp .env.example .env
# REQUIRED: set real secrets in .env
#   AUTH_SECRET=$(openssl rand -base64 32)
#   TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)
docker compose up --build
```

Open http://localhost:3000 and click **“Try the demo”** — or register your own
account and add demo accounts from **Connected Accounts**.

The compose stack runs PostgreSQL 16, Redis 7, a one-shot migration/seed job, and
the app (standalone Next.js build). `SEED_DEMO_DATA=false` in `.env` disables demo
seeding.

## Local development

Requirements: Node.js ≥ 20, PostgreSQL ≥ 14 (Redis optional — an in-memory fallback
is used when `REDIS_URL` is unset).

```bash
npm install
cp .env.example .env            # set DATABASE_URL + secrets
npx prisma migrate dev          # create schema (dev database)
npx prisma db seed              # optional: demo user + sample data
npm run dev                     # http://localhost:3000
```

Demo login after seeding: `demo@socialdash.local` / `demo-password-123`.

More detail (scripts, conventions, adding providers/widgets):
[DEVELOPMENT.md](DEVELOPMENT.md).

### Database setup

Any PostgreSQL works. Example:

```bash
createdb socialdash
# .env
DATABASE_URL=postgresql://user:pass@localhost:5432/socialdash
```

Migrations live in `prisma/migrations` and are applied with
`npx prisma migrate deploy` (production) or `npx prisma migrate dev` (development).
Schema documentation: [DATABASE.md](DATABASE.md).

### Redis setup

Optional in development, recommended in production (cache, sync locks, rate
limiting shared across instances):

```bash
REDIS_URL=redis://localhost:6379
```

Without it, a per-process in-memory driver provides the same interface.

### OAuth setup

- **Sign-in SSO (optional):** set `GOOGLE_CLIENT_ID/SECRET` and/or
  `MICROSOFT_CLIENT_ID/SECRET` (+ tenant). Redirect URI:
  `{APP_URL}/api/auth/callback/{google|microsoft-entra-id}`.
- **Mastodon:** create an app on your instance (Preferences → Development) with
  redirect URI `{APP_URL}/api/connect/mastodon/callback` and `read write:statuses`
  scopes, then set `MASTODON_INSTANCE_URL`, `MASTODON_CLIENT_ID`,
  `MASTODON_CLIENT_SECRET`.

All variables are documented in [.env.example](.env.example).

## Demo mode

Set `DEMO_MODE=true` (default in `.env.example`). This enables:

- the **“Try the demo”** one-click login on the sign-in page,
- connecting demo accounts (Aurora Coffee Co. across 10 platforms) from
  Connected Accounts,
- generated posts, notifications, conversations, analytics and scheduled posts.

Demo data is deterministic per account, labeled `demo` in the UI, and never
contacts external services. Set `DEMO_MODE=false` to disable all of it.

## Testing

```bash
npm test              # vitest: unit + DB-backed integration (authz, tenant isolation, sync)
npm run test:e2e      # Playwright: sign-up → demo accounts → widget lifecycle, mobile nav
npm run typecheck     # strict TypeScript
npm run lint
```

Integration tests need a PostgreSQL reachable via `DATABASE_URL` (they run against
`<database>_test`, created/pushed automatically) — see [TESTING.md](TESTING.md).

## Production deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for Docker, reverse-proxy (HTTPS) examples,
environment hardening, and scaling notes. Highlights:

- Run behind a TLS-terminating reverse proxy (Caddy/nginx/Traefik); the app sets
  secure cookies and strict security headers and trusts `X-Forwarded-*`.
- `AUTH_SECRET` and `TOKEN_ENCRYPTION_KEY` must be strong, stable secrets;
  rotating `TOKEN_ENCRYPTION_KEY` invalidates stored provider tokens.
- Apply migrations with `npx prisma migrate deploy` before starting new app
  versions (the compose file does this automatically).

## Documentation

| Doc | Contents |
| --- | --- |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Phased roadmap and current status |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, module boundaries, data flow |
| [SECURITY.md](SECURITY.md) | Auth flow, authorization model, token lifecycle, threat model |
| [PROVIDER_INTEGRATIONS.md](PROVIDER_INTEGRATIONS.md) | Per-platform requirements & adapter guide |
| [DATABASE.md](DATABASE.md) | Schema, tenancy, indexes, retention |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Docker, reverse proxy, HTTPS, production ops |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Local workflow, adding providers/widgets |
| [TESTING.md](TESTING.md) | Test layers and how to run them |
