import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import {
  handleSellerProducts,
  normalizeSellerProduct,
  type SellerProductsDependencies,
} from '../_shared/tiktok-shop-seller-products.ts';
import { ShopApiError } from '../_shared/tiktok-shop-seller.ts';

const workspaceId = '10000000-0000-0000-0000-000000000001';
const connectionId = '20000000-0000-0000-0000-000000000001';

function request(body: Record<string, unknown> = { workspace_id: workspaceId }): Request {
  return new Request('https://example.test/functions/v1/tiktok-shop-seller-products', {
    method: 'POST',
    headers: { authorization: 'Bearer user-jwt', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function dependencies(overrides: Partial<SellerProductsDependencies> = {}): SellerProductsDependencies {
  return {
    enabled: true,
    validateToken: async () => true,
    connectionForUser: async () => ({
      id: connectionId,
      sellerName: 'SANDBOX_BR',
      region: 'BR',
      status: 'CONNECTED',
      connectedAt: '2026-12-17T15:03:29.000Z',
    }),
    credentialForConnection: async () => ({
      accessCiphertext: 'ciphertext',
      accessExpiresAt: '2033-05-18T03:33:20.000Z',
      encryptionKeyId: 'legacy-v1',
      keyVersion: 1,
    }),
    decryptAccessToken: async () => 'access-token',
    listShops: async () => [{ shop_id: '7495139768519001793', shop_cipher: 'cipher-value', name: 'Loja', region: 'BR' }],
    saveShops: async (_workspace, _connection, shops) => shops.length,
    authorizedShops: async () => [{ shop_id: '7495139768519001793', shop_cipher: 'cipher-value', name: 'Loja', region: 'BR' }],
    searchProducts: async () => ({
      products: [{
        id: '1729000000000000001',
        title: 'Produto teste',
        status: 'ACTIVATE',
        main_images: [{ urls: ['https://example.com/img.jpg'] }],
        skus: [{ price: { sale_price: '49.90', currency: 'BRL' }, inventory: [{ quantity: 3 }, { quantity: 2 }] }],
      }],
      next_page_token: 'next',
      total_count: 1,
    }),
    ...overrides,
  };
}

describe('seller products endpoint', () => {
  it('lists normalized products without leaking token or cipher', async () => {
    const response = await handleSellerProducts(request(), dependencies());
    assert.equal(response.status, 200);
    const body = await response.json() as Record<string, unknown>;
    assert.equal(body.connected, true);
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('cipher-value'), false);
    assert.equal(serialized.includes('access-token'), false);
    const products = body.products as Array<Record<string, unknown>>;
    assert.equal(products[0].title, 'Produto teste');
    assert.equal(products[0].priceAmount, '49.90');
    assert.equal(products[0].stock, 5);
  });

  it('resyncs shops on demand when seller_shops is empty', async () => {
    let saved = 0;
    const response = await handleSellerProducts(request(), dependencies({
      listShops: async () => [],
      saveShops: async (_w, _c, shops) => { saved = shops.length; return shops.length; },
    }));
    assert.equal(response.status, 200);
    assert.equal(saved, 1);
  });

  it('reports disconnected workspace without calling the provider', async () => {
    let called = false;
    const response = await handleSellerProducts(request(), dependencies({
      connectionForUser: async () => null,
      searchProducts: async () => { called = true; return { products: [] }; },
    }));
    assert.equal(response.status, 200);
    assert.equal((await response.json() as { connected: boolean }).connected, false);
    assert.equal(called, false);
  });

  it('asks for reauthorization when the access token expired', async () => {
    const response = await handleSellerProducts(request(), dependencies({
      credentialForConnection: async () => ({
        accessCiphertext: 'ciphertext',
        accessExpiresAt: '2020-01-01T00:00:00.000Z',
        encryptionKeyId: 'legacy-v1',
        keyVersion: 1,
      }),
    }));
    assert.equal(response.status, 409);
    assert.equal((await response.json() as { error: string }).error, 'reauth_required');
  });

  it('maps provider auth failure to a generic reauth error', async () => {
    const response = await handleSellerProducts(request(), dependencies({
      searchProducts: async () => { throw new ShopApiError('unauthorized'); },
    }));
    assert.equal(response.status, 409);
    assert.equal((await response.json() as { error: string }).error, 'reauth_required');
  });

  it('rejects missing JWT and invalid workspace', async () => {
    const noAuth = new Request('https://example.test/', { method: 'POST', body: '{}' });
    assert.equal((await handleSellerProducts(noAuth, dependencies())).status, 401);
    assert.equal((await handleSellerProducts(request({ workspace_id: 'x' }), dependencies())).status, 400);
  });
});

describe('normalizeSellerProduct', () => {
  it('drops non-https images and tolerates missing fields', () => {
    const product = normalizeSellerProduct({ id: '123', main_images: [{ urls: ['http://example.com/x.jpg'] }] });
    assert.equal(product?.imageUrl, null);
    assert.equal(product?.title, 'Produto sem título');
    assert.equal(normalizeSellerProduct(null), null);
    assert.equal(normalizeSellerProduct({ title: 'sem id' }), null);
  });
});
