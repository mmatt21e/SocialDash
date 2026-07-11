# Deployment

## Docker Compose (reference stack)

```bash
cp .env.example .env
# set strong secrets:
#   AUTH_SECRET=$(openssl rand -base64 32)
#   TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32)
#   POSTGRES_PASSWORD=$(openssl rand -hex 16)
docker compose up --build -d
```

Services: `postgres` (16, volume-backed), `redis` (7, AOF persistence),
`migrate` (one-shot `prisma migrate deploy` + optional demo seed), `app`
(standalone Next.js, non-root user, healthcheck on `/api/health`).

Production adjustments:

- Remove the `postgres` port mapping (it binds to 127.0.0.1 by default here).
- Set `DEMO_MODE=false` and `SEED_DEMO_DATA=false` unless you want the demo.
- Set `APP_URL=https://your-domain` — OAuth redirect URIs derive from it.

## Reverse proxy & HTTPS

Terminate TLS in front of the app and forward standard headers.

**Caddy**

```
your-domain.com {
    reverse_proxy app:3000
}
```

**nginx**

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;
    # ssl_certificate ...; ssl_certificate_key ...;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

The app sets HSTS-compatible secure cookies automatically in production and trusts
`X-Forwarded-*` (`trustHost: true`). Do not expose port 3000 publicly.

## Environment variables

Required: `DATABASE_URL`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `APP_URL`.
Strongly recommended in production: `REDIS_URL` (mandatory when running more than
one app instance — locks, rate limits and OAuth state must be shared).
Optional: SSO + provider credentials, `DEMO_MODE`, `LOG_LEVEL`.
Startup fails fast with a readable message when required values are missing
(`src/lib/env.ts`). Never commit `.env`.

**Key rotation:** rotating `AUTH_SECRET` signs everyone out; rotating
`TOKEN_ENCRYPTION_KEY` invalidates stored provider tokens (accounts show as
revoked and must be reconnected). Both are safe, planned failure modes.

## Upgrades

1. Pull/build the new image.
2. Run `npx prisma migrate deploy` (the compose `migrate` service does this).
3. Roll app instances.

Migrations are forward-only; take a database snapshot before major upgrades.

## Cloud / self-hosted variants

- **Single VM:** the compose file as-is behind Caddy is a solid small setup.
- **Managed platforms:** any Node 20+ runtime works. Build with `npm run build`;
  run `.next/standalone/server.js`. Use managed Postgres + Redis; run the
  migration step as a release command.
- **Kubernetes:** run the `runner` image; put `migrate` in an init Job; use
  `/api/health` for liveness/readiness; multiple replicas require `REDIS_URL`.

## Operations

- **Health:** `GET /api/health` → `{status, checks: {database, cache}}` (503 when
  degraded).
- **Logs:** single-line JSON on stdout — ship with your collector of choice;
  sensitive keys are redacted at source.
- **Backups:** `postgres-data` volume (pg_dump or snapshots). Redis is
  reconstructable (cache/locks) — losing it is safe.
- **Background jobs:** Phase-2 introduces a BullMQ worker container reusing the
  same image (`node worker.js`); the compose file will gain one service.
