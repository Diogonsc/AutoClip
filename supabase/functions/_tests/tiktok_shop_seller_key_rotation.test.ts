import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import {
  decryptSellerCredentialWithKeyring, encryptSellerCredential, encryptSellerCredentialWithKeyring,
  importSellerCredentialKeyring, importSellerCredentialKeyringFromEnvironment, SELLER_LEGACY_KEY_ID, SellerCredentialError,
} from '../_shared/tiktok-shop-seller-crypto.ts';
import { rotateSellerCredentialBatch, type SellerRotationCandidate, type SellerRotationStore } from '../_shared/tiktok-shop-seller-key-rotation.ts';
import { createSellerObservability } from '../_shared/tiktok-shop-seller-observability.ts';

const oldMaterial = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
const newMaterial = 'ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA=';
const ws = '10000000-0000-0000-0000-000000000001';
const conn = '20000000-0000-0000-0000-000000000001';
const context = (kind: 'access' | 'refresh') => ({ workspaceId: ws, connectionId: conn, kind });

class RotationStore implements SellerRotationStore {
  row!: SellerRotationCandidate; claimed = false; concurrent = false; throwComplete = false; failed = 0; lastReason = '';
  async claim(_key: string, _worker: string, _limit: number) { if (this.claimed) return []; this.claimed = true; return [this.row]; }
  async complete(input: { connectionId: string; workerId: string; rotationFencingToken: number; credentialVersion: number; encryptionKeyId: string; accessCiphertext: string; refreshCiphertext: string }) {
    if (this.throwComplete) throw new Error('synthetic persistence failure');
    if (this.concurrent || input.connectionId !== this.row.connectionId || input.rotationFencingToken !== this.row.rotationFencingToken || input.credentialVersion !== this.row.credentialVersion) return false;
    this.row = { ...this.row, credentialVersion: this.row.credentialVersion + 1, encryptionKeyId: input.encryptionKeyId, accessCiphertext: input.accessCiphertext, refreshCiphertext: input.refreshCiphertext };
    return true;
  }
  async fail(input: { reason: 'DECRYPT_FAILED' | 'PERSIST_FAILED' }) { this.failed++; this.lastReason = input.reason; }
}

describe('Seller keyring and bounded rotation', () => {
  it('authenticates key id, envelope, IV/tag and AAD without fallback', async () => {
    const keyring = await importSellerCredentialKeyring({ activeKeyId: 'key-2026', legacyKeyId: SELLER_LEGACY_KEY_ID, keys: { [SELLER_LEGACY_KEY_ID]: oldMaterial, 'key-2026': newMaterial } });
    const encrypted = await encryptSellerCredentialWithKeyring(keyring, 'synthetic-access', context('access'));
    assert.equal(encrypted.keyId, 'key-2026');
    assert.equal(await decryptSellerCredentialWithKeyring(keyring, encrypted.ciphertext, encrypted.keyId, context('access')), 'synthetic-access');
    for (const mutated of [
      encrypted.ciphertext.replace('key-2026', 'key-2027'),
      `${encrypted.ciphertext}x`,
      encrypted.ciphertext.replace(/^v2:/, 'v1:'),
    ]) await assert.rejects(() => decryptSellerCredentialWithKeyring(keyring, mutated, encrypted.keyId, context('access')), SellerCredentialError);
    await assert.rejects(() => decryptSellerCredentialWithKeyring(keyring, encrypted.ciphertext, 'key-2027', context('access')), SellerCredentialError);
    await assert.rejects(() => decryptSellerCredentialWithKeyring(keyring, encrypted.ciphertext, encrypted.keyId, context('refresh')), SellerCredentialError);
  });

  it('permits legacy v1 only with its explicit legacy key id', async () => {
    const keyring = await importSellerCredentialKeyring({ activeKeyId: 'key-2026', legacyKeyId: SELLER_LEGACY_KEY_ID, keys: { [SELLER_LEGACY_KEY_ID]: oldMaterial, 'key-2026': newMaterial } });
    const legacyKey = keyring.keys.get(SELLER_LEGACY_KEY_ID)!;
    const legacy = await encryptSellerCredential(legacyKey, 'synthetic-refresh', context('refresh'));
    assert.equal(await decryptSellerCredentialWithKeyring(keyring, legacy, null, context('refresh')), 'synthetic-refresh');
    await assert.rejects(() => decryptSellerCredentialWithKeyring({ ...keyring, legacyKeyId: undefined }, legacy, null, context('refresh')), SellerCredentialError);
  });

  it('fails closed for an incomplete or malformed environment keyring', async () => {
    await assert.rejects(() => importSellerCredentialKeyringFromEnvironment({ legacyKey: oldMaterial, keyringJson: '' }), SellerCredentialError);
    await assert.rejects(() => importSellerCredentialKeyringFromEnvironment({ activeKeyId: 'key-2026', keyringJson: '{"key-2026":"not-base64"}' }), SellerCredentialError);
  });

  it('rotates a bounded legacy row atomically and is idempotent after completion', async () => {
    const keyring = await importSellerCredentialKeyring({ activeKeyId: 'key-2026', legacyKeyId: SELLER_LEGACY_KEY_ID, keys: { [SELLER_LEGACY_KEY_ID]: oldMaterial, 'key-2026': newMaterial } });
    const old = keyring.keys.get(SELLER_LEGACY_KEY_ID)!;
    const store = new RotationStore();
    store.row = { connectionId: conn, workspaceId: ws, credentialVersion: 4, rotationFencingToken: 8, encryptionKeyId: null, accessCiphertext: await encryptSellerCredential(old, 'access-before', context('access')), refreshCiphertext: await encryptSellerCredential(old, 'refresh-before', context('refresh')) };
    const observability = createSellerObservability({ sink: () => undefined, persistentSink: { async persist() { throw new Error('telemetry unavailable'); } } });
    assert.deepEqual(await rotateSellerCredentialBatch({ keyring, store, workerId: () => '30000000-0000-0000-0000-000000000001', observability }), { claimed: 1, migrated: 1, skipped: 0, concurrent: 0, failed: 0 });
    assert.equal(store.row.encryptionKeyId, 'key-2026');
    assert.equal(await decryptSellerCredentialWithKeyring(keyring, store.row.refreshCiphertext, store.row.encryptionKeyId, context('refresh')), 'refresh-before');
    assert.deepEqual(await rotateSellerCredentialBatch({ keyring, store }), { claimed: 0, migrated: 0, skipped: 0, concurrent: 0, failed: 0 });
  });

  it('does not overwrite a concurrent refresh/version change and fails closed on bad ciphertext', async () => {
    const keyring = await importSellerCredentialKeyring({ activeKeyId: 'key-2026', legacyKeyId: SELLER_LEGACY_KEY_ID, keys: { [SELLER_LEGACY_KEY_ID]: oldMaterial, 'key-2026': newMaterial } });
    const store = new RotationStore();
    store.row = { connectionId: conn, workspaceId: ws, credentialVersion: 4, rotationFencingToken: 8, encryptionKeyId: null, accessCiphertext: 'v1:bad:bad', refreshCiphertext: 'v1:bad:bad' };
    assert.deepEqual(await rotateSellerCredentialBatch({ keyring, store }), { claimed: 1, migrated: 0, skipped: 0, concurrent: 0, failed: 1 });
    assert.equal(store.failed, 1);
    const old = keyring.keys.get(SELLER_LEGACY_KEY_ID)!;
    store.claimed = false; store.concurrent = true;
    store.row = { ...store.row, accessCiphertext: await encryptSellerCredential(old, 'access', context('access')), refreshCiphertext: await encryptSellerCredential(old, 'refresh', context('refresh')) };
    assert.deepEqual(await rotateSellerCredentialBatch({ keyring, store }), { claimed: 1, migrated: 0, skipped: 0, concurrent: 1, failed: 0 });
    store.claimed = false; store.concurrent = false; store.throwComplete = true;
    assert.deepEqual(await rotateSellerCredentialBatch({ keyring, store }), { claimed: 1, migrated: 0, skipped: 0, concurrent: 0, failed: 1 });
    assert.equal(store.lastReason, 'PERSIST_FAILED');
  });
});
