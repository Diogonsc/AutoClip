import type { SellerOAuthClaim, SellerOAuthPersistence } from './tiktok-shop-seller-flow.ts';
import type { SellerShop } from './tiktok-shop-seller.ts';
import type { SellerRefreshLease, SellerRefreshStore } from './tiktok-shop-seller-refresh.ts';

type RpcResult<T> = { data: T | null; error: { message?: string } | null };

export type SellerOAuthRpcClient = {
  rpc<T>(name: string, arguments_: Record<string, unknown>): Promise<RpcResult<T>>;
};

function persistenceFailure(): never {
  // Database errors can contain SQL details. They never cross this domain boundary.
  throw new Error('Seller OAuth persistence failed');
}

type ClaimedStateRow = {
  id?: unknown;
  workspace_id?: unknown;
  connection_id?: unknown;
};

/**
 * Maps the reviewed RPC contract to the domain port. Use a JWT-scoped client for
 * `createState` and a service-role client for callback methods; never use this
 * adapter from browser code.
 */
export function createSellerOAuthPersistence(
  userClient: SellerOAuthRpcClient,
  backendClient: SellerOAuthRpcClient,
): SellerOAuthPersistence {
  return {
    async createState(workspaceId, stateHash) {
      const result = await userClient.rpc<string>('create_seller_oauth_state', {
        p_workspace: workspaceId,
        p_state_hash: stateHash,
        p_connection: null,
      });
      if (result.error || !result.data) persistenceFailure();
    },

    async claimState(stateHash): Promise<SellerOAuthClaim> {
      const result = await backendClient.rpc<ClaimedStateRow>('claim_seller_oauth_state', { p_state_hash: stateHash });
      const row = result.data;
      if (
        result.error || !row || typeof row.id !== 'string' || typeof row.workspace_id !== 'string'
        || (row.connection_id !== null && row.connection_id !== undefined && typeof row.connection_id !== 'string')
      ) persistenceFailure();
      return { id: row.id, workspaceId: row.workspace_id, connectionId: row.connection_id as string | null | undefined };
    },

    async failState(stateId) {
      const result = await backendClient.rpc<null>('fail_seller_oauth_state', { p_state: stateId });
      if (result.error) persistenceFailure();
    },

    async completeAuthorization(input) {
      const result = await backendClient.rpc<string>('complete_seller_oauth_authorization_v2', {
        p_state: input.stateId,
        p_connection: input.connectionId,
        p_open_id: input.openId,
        p_name: input.sellerName ?? null,
        p_region: input.region ?? null,
        p_scopes: input.scopes,
        p_enc_access: input.encryptedAccessToken,
        p_enc_refresh: input.encryptedRefreshToken,
        p_access_exp: input.accessExpiresAt,
        p_refresh_exp: input.refreshExpiresAt,
        p_key_version: input.keyVersion,
        p_key_id: input.encryptionKeyId,
      });
      if (result.error || result.data !== input.connectionId) persistenceFailure();
    },
  };
}

/**
 * Persists authorized shops (id + cipher) through the service-role RPC.
 * The cipher is a backend-only routing value and never reaches the browser.
 */
export async function saveSellerAuthorizedShops(
  backendClient: SellerOAuthRpcClient,
  workspaceId: string,
  connectionId: string,
  shops: SellerShop[],
): Promise<number> {
  const result = await backendClient.rpc<number>('upsert_seller_authorized_shops', {
    p_workspace: workspaceId,
    p_connection: connectionId,
    p_shops: shops.map((shop) => ({
      shop_id: shop.shop_id,
      shop_cipher: shop.shop_cipher,
      shop_name: shop.name ?? null,
      region: shop.region ?? null,
    })),
  });
  if (result.error || typeof result.data !== 'number') persistenceFailure();
  return result.data;
}


type RefreshLeaseRow = {
  state?: unknown;
  workspace_id?: unknown;
  seller_open_id?: unknown;
  credential_version?: unknown;
  fencing_token?: unknown;
};

type RefreshCredentialRow = {
  workspace_id?: unknown;
  seller_open_id?: unknown;
  refresh_ciphertext?: unknown;
  credential_version?: unknown;
  encryption_key_version?: unknown;
  encryption_key_id?: unknown;
};

/**
 * Service-role adapter for the credential refresh RPCs (lease + fencing).
 * complete uses the v2 contract so the new encryption_key_id is persisted.
 */
export function createSellerRefreshStore(backendClient: SellerOAuthRpcClient): SellerRefreshStore {
  return {
    async acquire(connectionId, workerId): Promise<SellerRefreshLease> {
      const result = await backendClient.rpc<RefreshLeaseRow>('acquire_seller_credential_refresh', {
        p_connection: connectionId,
        p_worker: workerId,
      });
      const row = result.data;
      if (result.error || !row || typeof row.state !== 'string') persistenceFailure();
      if (row.state === 'BUSY' || row.state === 'REAUTH_REQUIRED') return { state: row.state };
      if (
        row.state !== 'ACQUIRED'
        || typeof row.workspace_id !== 'string'
        || typeof row.seller_open_id !== 'string'
        || typeof row.credential_version !== 'number'
        || typeof row.fencing_token !== 'number'
      ) persistenceFailure();
      return {
        state: 'ACQUIRED',
        workspaceId: row.workspace_id,
        sellerOpenId: row.seller_open_id,
        credentialVersion: row.credential_version,
        fencingToken: row.fencing_token,
      };
    },

    async read(connectionId, workerId, fencingToken) {
      const result = await backendClient.rpc<RefreshCredentialRow>('read_seller_refresh_credential', {
        p_connection: connectionId,
        p_worker: workerId,
        p_fencing: fencingToken,
      });
      const row = result.data;
      if (
        result.error || !row
        || typeof row.workspace_id !== 'string'
        || typeof row.seller_open_id !== 'string'
        || typeof row.refresh_ciphertext !== 'string'
        || typeof row.credential_version !== 'number'
        || typeof row.encryption_key_version !== 'number'
        || (row.encryption_key_id !== null && row.encryption_key_id !== undefined && typeof row.encryption_key_id !== 'string')
      ) persistenceFailure();
      return {
        workspaceId: row.workspace_id,
        sellerOpenId: row.seller_open_id,
        refreshCiphertext: row.refresh_ciphertext,
        credentialVersion: row.credential_version,
        keyVersion: row.encryption_key_version,
        encryptionKeyId: (row.encryption_key_id as string | null | undefined) ?? null,
      };
    },

    async complete(input) {
      const result = await backendClient.rpc<boolean>('complete_seller_credential_refresh_v2', {
        p_connection: input.connectionId,
        p_worker: input.workerId,
        p_fencing: input.fencingToken,
        p_version: input.credentialVersion,
        p_key_id: input.encryptionKeyId,
        p_enc_access: input.accessCiphertext,
        p_enc_refresh: input.refreshCiphertext,
        p_access_exp: input.accessExpiresAt,
        p_refresh_exp: input.refreshExpiresAt,
      });
      if (result.error || typeof result.data !== 'boolean') persistenceFailure();
      return result.data;
    },

    async fail(input) {
      const result = await backendClient.rpc<boolean>('fail_seller_credential_refresh', {
        p_connection: input.connectionId,
        p_worker: input.workerId,
        p_fencing: input.fencingToken,
        p_version: input.credentialVersion,
        p_reason: input.reason,
        p_reauth: true,
      });
      if (result.error) persistenceFailure();
    },
  };
}
