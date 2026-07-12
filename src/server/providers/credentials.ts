import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { ProviderError } from "@/server/providers/types";

// Server-side credential store. Adapters call getAccessToken; tokens are
// decrypted in memory only and never returned by any API route.

export async function getAccessToken(accountId: string): Promise<string> {
  const credential = await prisma.oAuthCredential.findUnique({
    where: { connectedAccountId: accountId },
  });
  if (!credential) throw new ProviderError("No stored credential", "auth_revoked");
  if (credential.expiresAt && credential.expiresAt.getTime() < Date.now()) {
    throw new ProviderError("Access token expired", "auth_expired");
  }
  return decryptSecret(credential.accessTokenEncrypted);
}

export async function getRefreshToken(accountId: string): Promise<string | null> {
  const credential = await prisma.oAuthCredential.findUnique({
    where: { connectedAccountId: accountId },
  });
  if (!credential?.refreshTokenEncrypted) return null;
  return decryptSecret(credential.refreshTokenEncrypted);
}

export async function storeTokens(
  accountId: string,
  tokens: { accessToken: string; refreshToken?: string; expiresAt?: Date; scope?: string },
): Promise<void> {
  const data = {
    accessTokenEncrypted: encryptSecret(tokens.accessToken),
    refreshTokenEncrypted: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null,
    expiresAt: tokens.expiresAt ?? null,
    scope: tokens.scope,
  };
  await prisma.oAuthCredential.upsert({
    where: { connectedAccountId: accountId },
    create: { connectedAccountId: accountId, ...data },
    update: data,
  });
}
