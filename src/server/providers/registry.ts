import type { SocialProvider } from "@/server/providers/types";
import { demoProvider } from "@/server/providers/demo";
import { mastodonProvider } from "@/server/providers/mastodon";
import { notFound } from "@/lib/errors";

// Adding a platform = implement SocialProvider, register it here, and add
// client metadata in src/lib/providers-meta.ts. Nothing else changes.
const providers = new Map<string, SocialProvider>(
  [demoProvider, mastodonProvider].map((p) => [p.providerId, p]),
);

export function getProvider(providerId: string): SocialProvider {
  const provider = providers.get(providerId);
  if (!provider) throw notFound(`Provider "${providerId}"`);
  return provider;
}

export function hasProvider(providerId: string): boolean {
  return providers.has(providerId);
}

/** Providers with a live adapter that is currently configured via env. */
export function connectableProviders(): string[] {
  const ids = ["demo"];
  if (process.env.MASTODON_INSTANCE_URL && process.env.MASTODON_CLIENT_ID) ids.push("mastodon");
  return ids;
}
