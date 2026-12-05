import type { SellerTokens } from './tiktok-shop-seller-oauth.ts';
import {
  decryptSellerCredential,
  decryptSellerCredentialWithKeyring,
  encryptSellerCredential,
  encryptSellerCredentialWithKeyring,
  SELLER_CREDENTIAL_KEY_VERSION,
  type SellerCredentialKeyring,
} from './tiktok-shop-seller-crypto.ts';
import { classifySellerFailure, type SellerObservability } from './tiktok-shop-seller-observability.ts';

export type SellerRefreshLease = { state: 'ACQUIRED' | 'BUSY' | 'REAUTH_REQUIRED'; workspaceId?: string; sellerOpenId?: string; credentialVersion?: number; fencingToken?: number };
export type SellerRefreshStore = {
  acquire(connectionId: string, workerId: string): Promise<SellerRefreshLease>;
  read(connectionId: string, workerId: string, fencingToken: number): Promise<{ workspaceId: string; sellerOpenId: string; refreshCiphertext: string; credentialVersion: number; keyVersion: number; encryptionKeyId: string | null }>;
  complete(input: { connectionId: string; workerId: string; fencingToken: number; credentialVersion: number; encryptionKeyId: string | null; accessCiphertext: string; refreshCiphertext: string; accessExpiresAt: string; refreshExpiresAt: string }): Promise<boolean>;
  fail(input: { connectionId: string; workerId: string; fencingToken: number; credentialVersion: number; reason: string }): Promise<void>;
};
export class SellerRefreshError extends Error { constructor(public readonly code: 'busy' | 'reauth_required' | 'failed') { super('Seller credential refresh failed'); } }

export async function refreshSellerCredentials(input: {
  enabled: boolean; connectionId: string; workspaceId: string; accessExpiresAt: string; encryptionKey?: CryptoKey; keyring?: SellerCredentialKeyring;
  store: SellerRefreshStore; refresh(refreshToken: string, signal?: AbortSignal): Promise<SellerTokens>; workerId?: () => string; now?: () => number; marginMs?: number; signal?: AbortSignal; observability?: SellerObservability;
}): Promise<'fresh' | 'refreshed'> {
  if (!input.enabled) {
    input.observability?.emit({ operation: 'feature_flag', outcome: 'rejected', category: 'feature_disabled' });
    throw new SellerRefreshError('reauth_required');
  }
  const now = input.now ?? Date.now;
  if (Date.parse(input.accessExpiresAt) > now() + (input.marginMs ?? 60_000)) {
    input.observability?.emit({ operation: 'credential_refresh', outcome: 'succeeded' });
    return 'fresh';
  }
  const workerId = (input.workerId ?? (() => crypto.randomUUID()))();
  const lease = await input.store.acquire(input.connectionId, workerId);
  if (lease.state === 'BUSY') {
    input.observability?.emit({ operation: 'credential_refresh', outcome: 'contended', category: 'lease_busy' });
    throw new SellerRefreshError('busy');
  }
  const { workspaceId, sellerOpenId, credentialVersion, fencingToken } = lease;
  if (
    lease.state !== 'ACQUIRED' || !workspaceId || !sellerOpenId
    || typeof credentialVersion !== 'number' || !Number.isInteger(credentialVersion)
    || typeof fencingToken !== 'number' || !Number.isInteger(fencingToken)
  ) throw new SellerRefreshError('reauth_required');
  if (workspaceId !== input.workspaceId) {
    input.observability?.emit({ operation: 'credential_refresh', outcome: 'rejected', category: 'unauthorized' });
    throw new SellerRefreshError('reauth_required');
  }
  try {
    const stored = await input.store.read(input.connectionId, workerId, fencingToken);
    if (stored.workspaceId !== input.workspaceId || stored.sellerOpenId !== sellerOpenId || stored.credentialVersion !== credentialVersion || stored.keyVersion !== SELLER_CREDENTIAL_KEY_VERSION) throw new Error('refresh context mismatch');
    const context = { workspaceId: stored.workspaceId, connectionId: input.connectionId, keyVersion: stored.keyVersion };
    const refreshToken = input.keyring
      ? await decryptSellerCredentialWithKeyring(input.keyring, stored.refreshCiphertext, stored.encryptionKeyId, { ...context, kind: 'refresh' })
      : await decryptSellerCredential(requiredLegacyKey(input.encryptionKey), stored.refreshCiphertext, { ...context, kind: 'refresh' });
    const tokens = await input.refresh(refreshToken, input.signal);
    if (tokens.openId !== stored.sellerOpenId) throw new Error('seller identity mismatch');
    const encrypted = input.keyring
      ? await Promise.all([
        encryptSellerCredentialWithKeyring(input.keyring, tokens.accessToken, { ...context, kind: 'access' }),
        encryptSellerCredentialWithKeyring(input.keyring, tokens.refreshToken, { ...context, kind: 'refresh' }),
      ])
      : await Promise.all([
        encryptSellerCredential(requiredLegacyKey(input.encryptionKey), tokens.accessToken, { ...context, kind: 'access' }).then((ciphertext) => ({ ciphertext, keyId: null })),
        encryptSellerCredential(requiredLegacyKey(input.encryptionKey), tokens.refreshToken, { ...context, kind: 'refresh' }).then((ciphertext) => ({ ciphertext, keyId: null })),
      ]);
    if (encrypted[0].keyId !== encrypted[1].keyId) throw new Error('refresh key mismatch');
    const saved = await input.store.complete({ connectionId: input.connectionId, workerId, fencingToken, credentialVersion, encryptionKeyId: encrypted[0].keyId, accessCiphertext: encrypted[0].ciphertext, refreshCiphertext: encrypted[1].ciphertext, accessExpiresAt: tokens.accessExpiresAt, refreshExpiresAt: tokens.refreshExpiresAt });
    if (!saved) {
      input.observability?.emit({ operation: 'credential_refresh', outcome: 'contended', category: 'fencing_lost' });
      throw new Error('fencing lost');
    }
    input.observability?.emit({ operation: 'credential_refresh', outcome: 'succeeded' });
    return 'refreshed';
  } catch (error) {
    await input.store.fail({ connectionId: input.connectionId, workerId, fencingToken, credentialVersion, reason: 'REFRESH_OUTCOME_UNKNOWN' }).catch(() => undefined);
    input.observability?.emit({ operation: 'credential_refresh', outcome: 'failed', category: classifySellerFailure(error) });
    throw new SellerRefreshError('failed');
  }
}

function requiredLegacyKey(key: CryptoKey | undefined): CryptoKey {
  if (!key) throw new Error('legacy key unavailable');
  return key;
}
