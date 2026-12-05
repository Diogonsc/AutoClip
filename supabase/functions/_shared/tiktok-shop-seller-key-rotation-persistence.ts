import type { SellerRotationCandidate, SellerRotationStore } from './tiktok-shop-seller-key-rotation.ts';

type RpcResult<T> = { data: T | null; error: unknown | null };
export type SellerRotationRpcClient = { rpc<T>(name: string, args: Record<string, unknown>): Promise<RpcResult<T>> };

function failed(): never { throw new Error('Seller key rotation persistence unavailable'); }
function requiredString(value: unknown): string { if (typeof value !== 'string' || !value) failed(); return value; }
function requiredInteger(value: unknown): number { if (typeof value !== 'number' || !Number.isSafeInteger(value)) failed(); return value; }

/**
 * Backend-only adapter for the service-role RPCs. It intentionally exposes no
 * raw credential data beyond the bounded rotation worker's in-memory scope.
 */
export function createSellerRotationStore(client: SellerRotationRpcClient): SellerRotationStore {
  return {
    async claim(activeKeyId, workerId, limit) {
      const { data, error } = await client.rpc<Record<string, unknown>[]>('claim_seller_credential_key_rotation', {
        p_active_key_id: activeKeyId, p_worker: workerId, p_limit: limit,
      });
      if (error || !Array.isArray(data)) failed();
      return data.map((row): SellerRotationCandidate => ({
        connectionId: requiredString(row.connection_id), workspaceId: requiredString(row.workspace_id),
        credentialVersion: requiredInteger(row.credential_version), rotationFencingToken: requiredInteger(row.rotation_fencing_token),
        encryptionKeyId: row.encryption_key_id === null ? null : requiredString(row.encryption_key_id),
        accessCiphertext: requiredString(row.access_token_ciphertext), refreshCiphertext: requiredString(row.refresh_token_ciphertext),
      }));
    },
    async complete(input) {
      const { data, error } = await client.rpc<boolean>('complete_seller_credential_key_rotation', {
        p_connection: input.connectionId, p_worker: input.workerId, p_fencing: input.rotationFencingToken,
        p_version: input.credentialVersion, p_key_id: input.encryptionKeyId,
        p_enc_access: input.accessCiphertext, p_enc_refresh: input.refreshCiphertext,
      });
      if (error || typeof data !== 'boolean') failed();
      return data;
    },
    async fail(input) {
      const { data, error } = await client.rpc<boolean>('fail_seller_credential_key_rotation', {
        p_connection: input.connectionId, p_worker: input.workerId, p_fencing: input.rotationFencingToken,
        p_version: input.credentialVersion, p_reason: input.reason,
      });
      if (error || data !== true) failed();
    },
  };
}
