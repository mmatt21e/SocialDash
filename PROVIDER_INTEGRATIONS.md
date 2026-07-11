# Provider Integrations

## Principles

- **Official APIs only.** No scraping, no undocumented endpoints, no browser
  automation, no ToS violations.
- **No iframes.** Social platforms block embedding via CSP/`X-Frame-Options`;
  all content is rendered by SocialDash components from API data (or approved
  embed components in later phases where platforms offer them).
- **Normalize at the boundary.** Adapters convert platform payloads to the
  normalized models in `src/server/providers/types.ts`; nothing platform-shaped
  leaves the adapter.
- **Honest capability labeling.** Anything that needs approval, payment, or
  review is marked in `src/lib/providers-meta.ts` and shown in the UI.

## The adapter contract

```ts
interface SocialProvider {
  providerId: string;
  displayName: string;

  getAuthorizationUrl(userId: string, state: string): Promise<string>;
  exchangeAuthorizationCode(code: string): Promise<ConnectedAccountResult>;
  refreshAccessToken(accountId: string): Promise<void>;
  revokeConnection(accountId: string): Promise<void>;

  getProfile(accountId: string): Promise<SocialProfile>;
  getFeed(accountId: string, options: FeedOptions): Promise<FeedResult>;
  getNotifications(accountId: string): Promise<NormalizedNotification[]>;
  getMessages?(accountId: string, options: MessageOptions): Promise<MessageResult>;
  getAnalytics?(accountId: string, range: DateRange): Promise<AnalyticsResult>;
  createPost?(accountId: string, post: CreatePostRequest): Promise<PostResult>;
}
```

Failure signaling: throw `ProviderError` with a kind of `auth_expired`,
`auth_revoked`, `rate_limited` (+ retry-after), `unavailable`, `not_supported`, or
`unknown`. The sync layer maps these to account status, backoff and UI states.

### Adding a provider

1. Create `src/server/providers/<id>/index.ts` implementing `SocialProvider`.
2. Use `getAccessToken(accountId)` / `storeTokens(...)` from
   `src/server/providers/credentials.ts` — never persist raw tokens.
3. Register it in `src/server/providers/registry.ts` (and gate on env config in
   `connectableProviders()`).
4. Add client metadata (name, color, capabilities, requirements) in
   `src/lib/providers-meta.ts`.
5. Add adapter tests with mocked HTTP; never call live APIs in tests.

## Implemented adapters

### Demo (`demo`)

Deterministic sample data for every platform below; connects instantly via
`POST /api/accounts/demo` when `DEMO_MODE=true`. No network access. This is also
the mock layer for automated tests.

### Mastodon (`mastodon`)

- **Setup:** register an app on your instance (Preferences → Development) with
  redirect URI `{APP_URL}/api/connect/mastodon/callback`, scopes
  `read write:statuses`; set `MASTODON_INSTANCE_URL`, `MASTODON_CLIENT_ID`,
  `MASTODON_CLIENT_SECRET`.
- **Implemented:** OAuth code flow, profile, account feed (with `max_id`
  pagination), notifications (mention/reblog/favourite/follow → normalized
  kinds), status posting, token revocation. Mastodon user tokens don't expire, so
  refresh is a no-op. Rate-limit headers (`X-RateLimit-Reset`) are honored.
- **Honesty note:** implemented against the documented API but **not yet
  exercised against a live instance from this project**; treat as beta until
  verified against your instance.

## Platforms requiring external approval (mock/demo only today)

| Platform | What real integration requires |
| --- | --- |
| **Facebook Pages** | Meta developer app; App Review for `pages_read_engagement`, `pages_manage_posts`, `pages_messaging`; business verification; webhooks for real-time comments/messages. Page insights need `read_insights`. |
| **Instagram Business** | Instagram professional account linked to a Facebook Page; Meta App Review for `instagram_basic`, `instagram_manage_insights`, `instagram_content_publish`; messaging needs `instagram_manage_messages` + review. |
| **X (Twitter)** | Developer account; OAuth 2.0 + PKCE app. Free tier is effectively write-only with tiny quotas — **meaningful read access (timelines, mentions, DMs, analytics) requires a paid tier**. |
| **LinkedIn** | Marketing Developer Platform approval for organization posts/analytics (`r_organization_social`, `w_organization_social`, `rw_ads`); member feeds are heavily restricted. |
| **YouTube** | Google Cloud project with YouTube Data API v3 (free quota, 10k units/day); OAuth consent screen verification for production; YouTube Analytics API for channel metrics. |
| **TikTok** | TikTok for Developers app + audit for Login Kit and Display API; Content Posting API is a separate approval; analytics limited to owned accounts. |
| **Reddit** | App registration (free for personal-use scripts, OAuth). Commercial or high-volume use requires a commercial agreement. Rate limit ~100 QPM per client. |
| **Bluesky** | Open AT Protocol: app passwords or OAuth; no approval process. Best candidate for the next real adapter. |
| **Threads** | Meta developer app with Threads API access + App Review for `threads_basic`, `threads_content_publish`, insights scopes. |

Webhook support (Meta platforms, Reddit push via polling, Mastodon streaming) is
planned in the sync-worker phase; the dedupe-by-external-id design already makes
duplicate webhook deliveries idempotent.

## Feature-level constraints worth knowing

- **Unified inbox replies** need per-platform messaging permissions (Meta:
  `pages_messaging` + 24-hour window rules; X: paid tier; others vary). The UI
  labels reply support as unavailable until an adapter provides it.
- **Analytics** granularity differs wildly per platform; the normalized
  `SocialMetric` store keeps daily points per metric and the UI aggregates.
- **Trending topics / brand monitoring** require platform search APIs, most of
  which are approval- or payment-gated (X paid tier, Meta keyword restrictions).
  Sentiment will always be labeled as an automated estimate.
