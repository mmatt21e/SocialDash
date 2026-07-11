# Security

## Authentication flow

- **Credentials:** email + password, hashed with bcrypt (cost 12). Sign-in goes
  through Auth.js's credentials provider; failures are uniform (no user
  enumeration beyond the registration endpoint's explicit duplicate check).
- **SSO (optional):** Google / Microsoft Entra ID via Auth.js OAuth with PKCE and
  state handled by the framework. Redirect URIs must be registered exactly.
- **Sessions:** JWT strategy signed with `AUTH_SECRET`, stored in an
  httpOnly, SameSite=Lax cookie (Secure in production). Max age 30 days.
- Registration is rate limited per IP (10/hour) and validates input with Zod
  (password ≥ 10 chars).
- Suspended users (`isSuspended`) cannot authenticate.

## Authorization model

- Every domain object belongs to an `Organization`; users get access exclusively
  through `OrganizationMember` rows with a role:
  `OWNER > ADMIN > MANAGER > CONTENT_CREATOR = SUPPORT_AGENT > ANALYST > READ_ONLY`.
- **Every** service function takes the acting `userId` and calls
  `requireMembership` (or an equivalent per-resource check) before reading or
  writing. API routes cannot reach data without going through services.
- Client-supplied ids are never trusted: dashboards, widgets, accounts,
  notifications and conversations are resolved to their organization first, then
  checked. Cross-tenant requests return 403 without confirming existence details.
- Widget → account bindings are validated to be same-organization (tested).
- Dashboard share links grant access to stored layout structure only (widget
  titles/types/positions). They never expose provider data, widget configuration,
  or account identities, and viewing one grants no account access.
- Integration tests assert the isolation properties (`tests/integration/authz.test.ts`).

## OAuth token lifecycle (social connections)

1. **Connect:** `GET /api/connect/:provider` (authenticated) creates a random
   `state` (192-bit), stores `{userId, providerId, organizationId}` server-side
   with a 10-minute TTL, and redirects to the provider.
2. **Callback:** the state is looked up and **deleted (single-use)**; a mismatch in
   user or provider aborts. The code is exchanged server-side; redirect URIs are
   fixed, derived from `APP_URL`.
3. **Storage:** access/refresh tokens are encrypted with **AES-256-GCM**
   (`TOKEN_ENCRYPTION_KEY`, random 96-bit IV per value, auth tag verified on
   decrypt) in `OAuthCredential`. Tokens are decrypted only inside provider
   adapters at call time.
4. **Use:** all provider calls happen server-side. **No access token is ever
   included in an API response, page payload, or browser storage** — the accounts
   API exposes only expiry timestamps and scopes.
5. **Refresh:** adapters implement `refreshAccessToken`; expired credentials mark
   the account `EXPIRED` and the UI prompts reconnection.
6. **Revoke/disconnect:** `revokeConnection` best-effort revokes at the provider;
   the local credential and all synced data are removed via cascading deletes.

Rotating `TOKEN_ENCRYPTION_KEY` invalidates stored tokens (users must reconnect);
this is a supported, safe failure mode (decrypt errors mark accounts as revoked).

## Transport & headers

- Designed to run behind a TLS-terminating reverse proxy; cookies are Secure in
  production and the app trusts `X-Forwarded-*` (`trustHost`).
- Global headers (next.config.mjs): CSP (`default-src 'self'`,
  `frame-ancestors 'none'`, no remote scripts; remote **images/media** are allowed
  because avatars and post media are served by platforms' CDNs),
  `X-Frame-Options: DENY`, `nosniff`, restrictive `Permissions-Policy`,
  `Referrer-Policy: strict-origin-when-cross-origin`.
- CSRF: state-changing routes are JSON-only (no form encodings), cookies are
  SameSite=Lax, and Auth.js applies its own CSRF token to auth endpoints.

## Input validation & output

- Every request body/query is validated with Zod; unknown widget types, oversized
  configs (>20 KB), out-of-range layout values and malformed imports are rejected
  with 400s and field-level details.
- Dashboard import is treated as untrusted input: strict schema, versioned format,
  no account bindings importable.
- React escapes output by default; no `dangerouslySetInnerHTML` is used; Mastodon
  HTML content is stripped to plain text at the adapter boundary.

## Rate limiting & abuse

- Fixed-window limiter backed by the cache layer (Redis in production):
  registration (10/h/IP), demo login (20/h/IP), share-link reads (60/min/IP).
- Provider-side rate limits are honored by the sync layer (429 → `rate_limited`
  provider error with retry-after, exponential backoff on repeated failures,
  per-account sync locks prevent thundering herds).

## Logging, audit & secrets

- Logs are structured JSON with defensive redaction of keys matching
  token/secret/password/authorization/cookie patterns; message bodies and post
  content are not logged.
- `AuditEvent` records security-relevant actions (register, connect/disconnect
  account, dashboard create/delete/share, widget changes) with actor, org, target
  and pre-redacted metadata.
- All secrets come from environment variables; `.env` is gitignored and
  `.env.example` contains placeholders only. Startup validates required secrets
  (`src/lib/env.ts`).

## Threat assumptions

- The database and Redis are on a private network; their compromise is out of
  scope for the encryption-at-rest layer (which protects tokens against DB dumps
  and backups, not a fully compromised app server).
- Platform APIs are treated as untrusted input (typed errors, strict parsing) but
  not as adversarial actors.
- Multiple app instances may run concurrently; coordination (locks, rate limits,
  OAuth state) must go through Redis in that topology — set `REDIS_URL`.

## Reporting

Please open a private security advisory (or contact the maintainers directly)
rather than filing a public issue for vulnerabilities.
