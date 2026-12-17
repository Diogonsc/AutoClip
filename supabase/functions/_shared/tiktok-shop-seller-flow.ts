import {
  createSellerState,
  hashSellerState,
  sellerRowAuthorizeUrl,
  type SellerTokens,
} from './tiktok-shop-seller-oauth.ts';
import {
  SELLER_CREDENTIAL_KEY_VERSION,
  encryptSellerCredential,
  encryptSellerCredentialWithKeyring,
  type SellerCredentialKeyring,
  type SellerCredentialContext,
} from './tiktok-shop-seller-crypto.ts';
import { classifySellerFailure, type SellerObservability } from './tiktok-shop-seller-observability.ts';

export type SellerOAuthClaim = {
  id: string;
  workspaceId: string;
  connectionId?: string | null;
};

export type SellerOAuthPersistence = {
  createState(workspaceId: string, stateHash: string): Promise<void>;
  claimState(stateHash: string): Promise<SellerOAuthClaim>;
  failState(stateId: string): Promise<void>;
  completeAuthorization(input: {
    stateId: string;
    workspaceId: string;
    connectionId: string;
    openId: string;
    sellerName?: string;
    region?: string;
    scopes: string[];
    encryptedAccessToken: string;
    encryptedRefreshToken: string;
    accessExpiresAt: string;
    refreshExpiresAt: string;
    keyVersion: number;
    encryptionKeyId: string | null;
  }): Promise<void>;
};

export type SellerOAuthStartDependencies = {
  enabled: boolean;
  serviceId: string;
  persistence: SellerOAuthPersistence;
  state?: () => string;
};

export type SellerOAuthCallbackDependencies = {
  enabled: boolean;
  persistence: SellerOAuthPersistence;
  /**
   * Best-effort shop sync after the credential is saved. A failure here must
   * never undo a completed authorization; the products endpoint re-syncs on
   * demand when seller_shops is empty.
   */
  syncAuthorizedShops?: (input: {
    workspaceId: string;
    connectionId: string;
    accessToken: string;
    signal?: AbortSignal;
  }) => Promise<number>;
  exchangeCode(code: string, signal?: AbortSignal): Promise<SellerTokens>;
  encryptionKey?: CryptoKey;
  keyring?: SellerCredentialKeyring;
  observability?: SellerObservability;
  connectionId?: () => string;
};

/** Minimum scopes for the Seller connection capabilities implemented locally. */
export const SELLER_REQUIRED_SCOPES = ['seller.authorization.info', 'seller.product.basic'] as const;

export class SellerOAuthFlowError extends Error {
  constructor(public readonly code: 'feature_unavailable' | 'invalid_request' | 'authorization_denied' | 'authorization_failed') {
    super('TikTok Shop Seller authorization could not be completed');
  }
}
function requireEnabled(enabled: boolean): void {
  if (!enabled) throw new SellerOAuthFlowError('feature_unavailable');
}

function requiredLegacyKey(key: CryptoKey | undefined): CryptoKey {
  if (!key) throw new SellerOAuthFlowError('authorization_failed');
  return key;
}

function uuid(): string {
  return crypto.randomUUID();
}

function credentialContext(workspaceId: string, connectionId: string, kind: 'access' | 'refresh'): SellerCredentialContext {
  return { workspaceId, connectionId, kind, keyVersion: SELLER_CREDENTIAL_KEY_VERSION };
}

function validSellerTokens(tokens: SellerTokens): boolean {
  const accessExpiry = Date.parse(tokens.accessExpiresAt);
  const refreshExpiry = Date.parse(tokens.refreshExpiresAt);
  return Boolean(tokens.openId && tokens.accessToken && tokens.refreshToken)
    && Number.isFinite(accessExpiry) && Number.isFinite(refreshExpiry)
    && accessExpiry > Date.now() && refreshExpiry >= accessExpiry
    && SELLER_REQUIRED_SCOPES.every((scope) => tokens.scopes.includes(scope));
}

/**
 * The authenticated Edge Function adapter must call the user-scoped state RPC.
 * The database derives the actor from auth.uid(); no caller-supplied user id is trusted.
 */
export async function startSellerOAuth(
  workspaceId: string,
  dependencies: SellerOAuthStartDependencies,
): Promise<{ authorizationUrl: string; state: string }> {
  requireEnabled(dependencies.enabled);
  if (!workspaceId || !dependencies.serviceId) throw new SellerOAuthFlowError('invalid_request');

  const state = (dependencies.state ?? createSellerState)();
  if (!state) throw new SellerOAuthFlowError('invalid_request');
  await dependencies.persistence.createState(workspaceId, await hashSellerState(state));

  return { authorizationUrl: sellerRowAuthorizeUrl(dependencies.serviceId, state), state };
}

/** Local callback domain handler. It contains no HTTP route and never logs secrets. */
export async function completeSellerOAuthCallback(
  query: { state?: string | null; code?: string | null; error?: string | null },
  dependencies: SellerOAuthCallbackDependencies,
  signal?: AbortSignal,
): Promise<{ connectionId: string; shopsSynced?: number }> {
  requireEnabled(dependencies.enabled);
  dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'started', stage: 'callback_received' });
  if (!query.state) {
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'rejected', stage: 'state_rejected', category: 'invalid_state' });
    throw new SellerOAuthFlowError('invalid_request');
  }
  let claimed: SellerOAuthClaim;
  try {
    claimed = await dependencies.persistence.claimState(await hashSellerState(query.state));
  } catch (error) {
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'rejected', stage: 'state_rejected', category: classifySellerFailure(error) });
    throw error;
  }
  dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'succeeded', stage: 'state_claimed' });
  if (query.error || !query.code) {
    await dependencies.persistence.failState(claimed.id);
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'rejected', category: 'authorization_denied' });
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'rejected', stage: 'authorization_interrupted', category: 'authorization_denied' });
    throw new SellerOAuthFlowError('authorization_denied');
  }

  let exchangeSucceeded = false;
  try {
    dependencies.observability?.emit({ operation: 'oauth_exchange', outcome: 'started', stage: 'exchange_started' });
    const tokens = await dependencies.exchangeCode(query.code, signal);
    if (!validSellerTokens(tokens)) throw new SellerOAuthFlowError('authorization_failed');
    exchangeSucceeded = true;
    dependencies.observability?.emit({ operation: 'oauth_exchange', outcome: 'succeeded', stage: 'exchange_validated' });
    const connectionId = claimed.connectionId ?? (dependencies.connectionId ?? uuid)();
    const encrypted = dependencies.keyring
      ? await Promise.all([
        encryptSellerCredentialWithKeyring(dependencies.keyring, tokens.accessToken, credentialContext(claimed.workspaceId, connectionId, 'access')),
        encryptSellerCredentialWithKeyring(dependencies.keyring, tokens.refreshToken, credentialContext(claimed.workspaceId, connectionId, 'refresh')),
      ])
      : await Promise.all([
        encryptSellerCredential(requiredLegacyKey(dependencies.encryptionKey), tokens.accessToken, credentialContext(claimed.workspaceId, connectionId, 'access')).then((ciphertext) => ({ ciphertext, keyId: null })),
        encryptSellerCredential(requiredLegacyKey(dependencies.encryptionKey), tokens.refreshToken, credentialContext(claimed.workspaceId, connectionId, 'refresh')).then((ciphertext) => ({ ciphertext, keyId: null })),
      ]);
    if (encrypted[0].keyId !== encrypted[1].keyId) throw new SellerOAuthFlowError('authorization_failed');

    dependencies.observability?.emit({ operation: 'credential_persist', outcome: 'started', stage: 'persistence_started' });
    await dependencies.persistence.completeAuthorization({
      stateId: claimed.id,
      workspaceId: claimed.workspaceId,
      connectionId,
      openId: tokens.openId,
      sellerName: tokens.sellerName,
      region: tokens.region,
      scopes: tokens.scopes,
      encryptedAccessToken: encrypted[0].ciphertext,
      encryptedRefreshToken: encrypted[1].ciphertext,
      accessExpiresAt: tokens.accessExpiresAt,
      refreshExpiresAt: tokens.refreshExpiresAt,
      keyVersion: SELLER_CREDENTIAL_KEY_VERSION,
      encryptionKeyId: encrypted[0].keyId,
    });
    dependencies.observability?.emit({ operation: 'credential_persist', outcome: 'succeeded', stage: 'persistence_completed' });
    let shopsSynced: number | undefined;
    if (dependencies.syncAuthorizedShops) {
      try {
        shopsSynced = await dependencies.syncAuthorizedShops({
          workspaceId: claimed.workspaceId,
          connectionId,
          accessToken: tokens.accessToken,
          signal,
        });
        dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'succeeded', count: shopsSynced });
      } catch (error) {
        // The authorization and credential are already saved. Shop sync is
        // retried on demand by the products endpoint; never fail the callback.
        dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'failed', category: classifySellerFailure(error), count: 0 });
      }
    }
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'succeeded', stage: 'authorization_completed' });
    return { connectionId, ...(shopsSynced === undefined ? {} : { shopsSynced }) };
  } catch (error) {
    // State stays terminal after a remote or persistence failure; it is never replayable.
    await dependencies.persistence.failState(claimed.id).catch(() => undefined);
    const category = classifySellerFailure(error);
    if (!exchangeSucceeded) dependencies.observability?.emit({ operation: 'oauth_exchange', outcome: 'failed', category, stage: 'exchange_rejected' });
    else dependencies.observability?.emit({ operation: 'credential_persist', outcome: 'failed', category, stage: 'persistence_rejected' });
    dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'failed', category, stage: 'authorization_interrupted' });
    throw new SellerOAuthFlowError('authorization_failed');
  }
}
