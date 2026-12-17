import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import { createSellerRefreshStore, type SellerOAuthRpcClient } from '../_shared/tiktok-shop-seller-persistence.ts';

function fakeClient(responses: Record<string, unknown>): { client: SellerOAuthRpcClient; calls: Array<{ name: string; args: Record<string, unknown> }> } {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  return {
    calls,
    client: {
      async rpc<T>(name: string, args: Record<string, unknown>) {
        calls.push({ name, args });
        return { data: (responses[name] ?? null) as T | null, error: null };
      },
    },
  };
}

describe('seller refresh store adapter', () => {
  it('maps acquire/read/complete v2/fail RPC contracts', async () => {
    const { client, calls } = fakeClient({
      acquire_seller_credential_refresh: {
        state: 'ACQUIRED',
        workspace_id: 'ws-1',
        seller_open_id: 'open-1',
        credential_version: 3,
        fencing_token: 7,
      },
      read_seller_refresh_credential: {
        workspace_id: 'ws-1',
        seller_open_id: 'open-1',
        refresh_ciphertext: 'refresh-ciphertext',
        credential_version: 3,
        encryption_key_version: 1,
        encryption_key_id: 'legacy-v1',
      },
      complete_seller_credential_refresh_v2: true,
      fail_seller_credential_refresh: true,
    });
    const store = createSellerRefreshStore(client);

    const lease = await store.acquire('conn-1', 'worker-1');
    assert.deepEqual(lease, {
      state: 'ACQUIRED',
      workspaceId: 'ws-1',
      sellerOpenId: 'open-1',
      credentialVersion: 3,
      fencingToken: 7,
    });

    const stored = await store.read('conn-1', 'worker-1', 7);
    assert.equal(stored.refreshCiphertext, 'refresh-ciphertext');
    assert.equal(stored.encryptionKeyId, 'legacy-v1');

    const saved = await store.complete({
      connectionId: 'conn-1',
      workerId: 'worker-1',
      fencingToken: 7,
      credentialVersion: 3,
      encryptionKeyId: 'legacy-v1',
      accessCiphertext: 'access-ciphertext',
      refreshCiphertext: 'new-refresh-ciphertext',
      accessExpiresAt: '2026-12-24T00:00:00.000Z',
      refreshExpiresAt: '2027-12-24T00:00:00.000Z',
    });
    assert.equal(saved, true);

    await store.fail({
      connectionId: 'conn-1',
      workerId: 'worker-1',
      fencingToken: 7,
      credentialVersion: 3,
      reason: 'REFRESH_OUTCOME_UNKNOWN',
    });

    assert.deepEqual(calls.map((call) => call.name), [
      'acquire_seller_credential_refresh',
      'read_seller_refresh_credential',
      'complete_seller_credential_refresh_v2',
      'fail_seller_credential_refresh',
    ]);
    assert.equal(calls[2].args.p_key_id, 'legacy-v1');
    assert.equal(calls[2].args.p_fencing, 7);
    assert.equal(calls[3].args.p_reauth, true);
  });

  it('passes through BUSY and REAUTH_REQUIRED lease states', async () => {
    for (const state of ['BUSY', 'REAUTH_REQUIRED'] as const) {
      const { client } = fakeClient({ acquire_seller_credential_refresh: { state } });
      const lease = await createSellerRefreshStore(client).acquire('conn-1', 'worker-1');
      assert.deepEqual(lease, { state });
    }
  });

  it('rejects malformed RPC rows without leaking database details', async () => {
    const { client } = fakeClient({ acquire_seller_credential_refresh: { state: 'ACQUIRED' } });
    await assert.rejects(
      () => createSellerRefreshStore(client).acquire('conn-1', 'worker-1'),
      /Seller OAuth persistence failed/,
    );
  });
});
