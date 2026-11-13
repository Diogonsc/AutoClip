import {
  decryptSellerCredentialWithKeyring,
  encryptSellerCredentialWithKeyring,
  type SellerCredentialKeyring,
} from './tiktok-shop-seller-crypto.ts';
import { classifySellerFailure, type SellerObservability } from './tiktok-shop-seller-observability.ts';

export type SellerRotationCandidate = {
  connectionId: string; workspaceId: string; credentialVersion: number;
  rotationFencingToken: number; encryptionKeyId: string | null;
  accessCiphertext: string; refreshCiphertext: string;
};
export type SellerRotationStore = {
  claim(activeKeyId: string, workerId: string, limit: number): Promise<SellerRotationCandidate[]>;
  complete(input: {
    connectionId: string; workerId: string; rotationFencingToken: number; credentialVersion: number;
    encryptionKeyId: string; accessCiphertext: string; refreshCiphertext: string;
  }): Promise<boolean>;
  fail(input: { connectionId: string; workerId: string; rotationFencingToken: number; credentialVersion: number; reason: 'DECRYPT_FAILED' | 'PERSIST_FAILED' }): Promise<void>;
};
export type SellerRotationResult = { claimed: number; migrated: number; skipped: number; concurrent: number; failed: number };

/** Safe structured fields for an Edge Function logger; never includes credential material. */
export function sellerRotationLogFields(result: SellerRotationResult): Record<string, number | string> {
  return { event: 'seller_key_rotation_batch', ...result };
}

/** Processes one bounded page. It never logs or returns credential material. */
export async function rotateSellerCredentialBatch(input: {
  keyring: SellerCredentialKeyring; store: SellerRotationStore; workerId?: () => string; limit?: number; observability?: SellerObservability;
}): Promise<SellerRotationResult> {
  const workerId = (input.workerId ?? (() => crypto.randomUUID()))();
  const candidates = await input.store.claim(input.keyring.activeKeyId, workerId, input.limit ?? 25);
  const result: SellerRotationResult = { claimed: candidates.length, migrated: 0, skipped: 0, concurrent: 0, failed: 0 };
  input.observability?.emit({ operation: 'key_rotation', outcome: 'started', count: candidates.length });
  for (const row of candidates) {
    if (row.encryptionKeyId === input.keyring.activeKeyId) { result.skipped++; continue; }
    let nextAccess: { keyId: string; ciphertext: string };
    let nextRefresh: { keyId: string; ciphertext: string };
    try {
      const access = await decryptSellerCredentialWithKeyring(input.keyring, row.accessCiphertext, row.encryptionKeyId, { workspaceId: row.workspaceId, connectionId: row.connectionId, kind: 'access' });
      const refresh = await decryptSellerCredentialWithKeyring(input.keyring, row.refreshCiphertext, row.encryptionKeyId, { workspaceId: row.workspaceId, connectionId: row.connectionId, kind: 'refresh' });
      nextAccess = await encryptSellerCredentialWithKeyring(input.keyring, access, { workspaceId: row.workspaceId, connectionId: row.connectionId, kind: 'access' });
      nextRefresh = await encryptSellerCredentialWithKeyring(input.keyring, refresh, { workspaceId: row.workspaceId, connectionId: row.connectionId, kind: 'refresh' });
      if (nextAccess.keyId !== nextRefresh.keyId) throw new Error('key mismatch');
    } catch (error) {
      result.failed++;
      await input.store.fail({ connectionId: row.connectionId, workerId, rotationFencingToken: row.rotationFencingToken, credentialVersion: row.credentialVersion, reason: 'DECRYPT_FAILED' }).catch(() => undefined);
      input.observability?.emit({ operation: 'key_rotation', outcome: 'failed', category: classifySellerFailure(error) });
      continue;
    }
    try {
      const saved = await input.store.complete({ connectionId: row.connectionId, workerId, rotationFencingToken: row.rotationFencingToken, credentialVersion: row.credentialVersion, encryptionKeyId: nextAccess.keyId, accessCiphertext: nextAccess.ciphertext, refreshCiphertext: nextRefresh.ciphertext });
      if (saved) result.migrated++; else {
        result.concurrent++;
        input.observability?.emit({ operation: 'key_rotation', outcome: 'contended', category: 'fencing_lost' });
      }
    } catch (error) {
      result.failed++;
      await input.store.fail({ connectionId: row.connectionId, workerId, rotationFencingToken: row.rotationFencingToken, credentialVersion: row.credentialVersion, reason: 'PERSIST_FAILED' }).catch(() => undefined);
      input.observability?.emit({ operation: 'key_rotation', outcome: 'failed', category: classifySellerFailure(error) });
    }
  }
  input.observability?.emit({ operation: 'key_rotation', outcome: result.failed > 0 ? 'interrupted' : 'succeeded', count: result.migrated });
  return result;
}
