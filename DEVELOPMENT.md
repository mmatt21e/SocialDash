# Development

## Setup

```bash
npm install
cp .env.example .env           # set DATABASE_URL, AUTH_SECRET, TOKEN_ENCRYPTION_KEY
npx prisma migrate dev
npx prisma db seed             # optional demo data (demo@socialdash.local / demo-password-123)
npm run dev
```

Redis is optional locally (in-memory fallback). Postgres is required.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `start` | Production build / serve |
| `npm run typecheck` | Strict `tsc --noEmit` |
| `npm run lint` | ESLint (next/core-web-vitals) |
| `npm test` | Vitest unit + integration (needs Postgres) |
| `npm run test:e2e` | Playwright (builds on `npm run start`, see TESTING.md) |
| `npm run db:migrate:dev` | Create/apply dev migrations |
| `npm run db:seed` | Seed demo data |

## Code layout

```
src/
  app/                  # routes: (auth), (app), share, api/**
  components/
    ui/                 # shadcn-style primitives
    shell/              # app chrome (nav, placeholders)
    dashboard/          # grid editor, widget frame, dialogs
    widgets/            # widget content components + renderer
  hooks/                # TanStack Query data hooks
  stores/               # zustand (editor state)
  lib/                  # shared: schemas (zod), errors, crypto, cache, api wrappers,
                        # logger, audit, rate limit, client helpers, provider metadata
  server/
    services/           # authorization + business logic (users, orgs, dashboards,
                        # widgets, accounts, social reads, templates)
    sync/               # provider → normalized store synchronization
    providers/          # SocialProvider contract, registry, demo + mastodon adapters
prisma/                 # schema, migrations, seed
tests/                  # vitest (unit/, integration/, helpers/)
e2e/                    # Playwright specs
```

Layering rules are described in ARCHITECTURE.md. The important ones while coding:

- Routes never touch Prisma directly — always through `src/server/services`.
- Services never import the HTTP/auth layer — throw `ApiError` from `lib/errors`.
- Anything provider-shaped stays inside `src/server/providers/<id>/`.
- Client and server share validation through `src/lib/schemas.ts` only.

## Adding a widget type

1. Component in `src/components/widgets/<type>-widget.tsx` (use the data hooks or
   add one in `src/hooks/use-widget-data.ts`; reuse `WidgetLoading/Error/Empty`).
2. Map it in `widget-renderer.tsx`.
3. Add default sizing in `src/server/services/widgets.ts` (`DEFAULT_SIZES`) and a
   library entry in `add-widget-dialog.tsx`.
4. Extend `WIDGET_TYPES` in `src/lib/schemas.ts`.
5. If it has settings, extend `widget-settings-dialog.tsx` (config is free-form
   JSON validated per type at render time).

## Adding a provider

See PROVIDER_INTEGRATIONS.md — adapter module + registry entry + metadata + tests.

## Conventions

- Strict TypeScript; `any` only where a library forces it (documented inline).
- Zod-validate every API input; return errors via the shared envelope.
- Comments explain constraints, not restatements of code.
- Never log tokens, message bodies or personal content.
- Migrations are committed; `prisma migrate dev` for schema changes.
