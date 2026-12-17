import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import {
  handleSellerProducts,
  normalizeSellerProduct,
  type SellerProductsDependencies,
} from '../_shared/tiktok-shop-seller-products.ts';
import { ShopApiError } from '../_shared/tiktok-shop-seller.ts';
import { SellerRefreshError } from '../_shared/tiktok-shop-seller-refresh.ts';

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

  it('refreshes an expired access token once and lists products', async () => {
    let reads = 0;
    let refreshes = 0;
    const response = await handleSellerProducts(request(), dependencies({
      credentialForConnection: async () => {
        reads += 1;
        return {
          accessCiphertext: reads === 1 ? 'old-ciphertext' : 'new-ciphertext',
          accessExpiresAt: reads === 1 ? '2020-01-01T00:00:00.000Z' : '2033-05-18T03:33:20.000Z',
          encryptionKeyId: 'legacy-v1',
          keyVersion: 1,
        };
      },
      refreshCredential: async () => { refreshes += 1; return 'refreshed'; },
    }));
    assert.equal(response.status, 200);
    assert.equal(refreshes, 1);
    assert.equal(reads, 2);
    const body = await response.json() as { products: unknown[] };
    assert.equal(body.products.length, 1);
    assert.equal(JSON.stringify(body).includes('ciphertext'), false);
  });

  it('does not refresh a valid access token', async () => {
    let refreshes = 0;
    const response = await handleSellerProducts(request(), dependencies({
      refreshCredential: async () => { refreshes += 1; return 'refreshed'; },
    }));
    assert.equal(response.status, 200);
    assert.equal(refreshes, 0);
  });

  it('falls back to generic reauth when refresh fails, without leaking details', async () => {
    const response = await handleSellerProducts(request(), dependencies({
      credentialForConnection: async () => ({
        accessCiphertext: 'ciphertext',
        accessExpiresAt: '2020-01-01T00:00:00.000Z',
        encryptionKeyId: 'legacy-v1',
        keyVersion: 1,
      }),
      refreshCredential: async () => { throw new SellerRefreshError('failed'); },
    }));
    assert.equal(response.status, 409);
    const text = await response.text();
    assert.equal((JSON.parse(text) as { error: string }).error, 'reauth_required');
    assert.equal(text.includes('ciphertext'), false);
  });

  it('reports refresh_in_progress when another worker holds the lease', async () => {
    const response = await handleSellerProducts(request(), dependencies({
      credentialForConnection: async () => ({
        accessCiphertext: 'ciphertext',
        accessExpiresAt: '2020-01-01T00:00:00.000Z',
        encryptionKeyId: 'legacy-v1',
        keyVersion: 1,
      }),
      refreshCredential: async () => { throw new SellerRefreshError('busy'); },
    }));
    assert.equal(response.status, 409);
    assert.equal((await response.json() as { error: string }).error, 'refresh_in_progress');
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

  it('reads the image from every plausible provider shape', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ main_images: [{ urls: ['https://cdn.example.com/a.jpg'], thumb_urls: ['https://cdn.example.com/t.jpg'] }] }, 'https://cdn.example.com/a.jpg'],
      [{ main_images: [{ thumb_urls: ['https://cdn.example.com/t.jpg'] }] }, 'https://cdn.example.com/t.jpg'],
      [{ main_images: ['https://cdn.example.com/a.jpg'] }, 'https://cdn.example.com/a.jpg'],
      [{ mainImages: [{ thumbUrls: ['https://cdn.example.com/t.jpg'] }] }, 'https://cdn.example.com/t.jpg'],
      [{ images: ['https://cdn.example.com/a.jpg'] }, 'https://cdn.example.com/a.jpg'],
      [{ images: [{ url: 'https://cdn.example.com/a.jpg' }] }, 'https://cdn.example.com/a.jpg'],
      [{ image_urls: ['https://cdn.example.com/a.jpg'] }, 'https://cdn.example.com/a.jpg'],
      [{ image_url: 'https://cdn.example.com/a.jpg' }, 'https://cdn.example.com/a.jpg'],
      [{ imageUrl: 'https://cdn.example.com/a.jpg' }, 'https://cdn.example.com/a.jpg'],
      [{ skus: [{ sku_img: { urls: ['https://cdn.example.com/sku.jpg'] } }] }, 'https://cdn.example.com/sku.jpg'],
      [{ skus: [{ image: 'https://cdn.example.com/sku.jpg' }] }, 'https://cdn.example.com/sku.jpg'],
      // Skips http/empty entries and keeps scanning for an https URL.
      [{ main_images: [{ urls: ['http://example.com/x.jpg', ''] }, { urls: ['https://cdn.example.com/b.jpg'] }] }, 'https://cdn.example.com/b.jpg'],
    ];
    for (const [fields, expected] of cases) {
      assert.equal(normalizeSellerProduct({ id: '123', ...fields })?.imageUrl, expected, JSON.stringify(fields));
    }
    assert.equal(normalizeSellerProduct({ id: '123', main_images: [] })?.imageUrl, null);
    assert.equal(normalizeSellerProduct({ id: '123', image_url: 'http://example.com/x.jpg' })?.imageUrl, null);
  });

  it('enriches missing images from product detail and tolerates detail failure', async () => {
    const searchWithoutImage = async () => ({
      products: [{ id: '1729000000000000001', title: 'Sem imagem na busca', status: 'ACTIVATE', skus: [] }],
      total_count: 1,
    });
    const enriched = await handleSellerProducts(request(), dependencies({
      searchProducts: searchWithoutImage,
      productDetail: async () => ({ main_images: [{ urls: ['https://cdn.example.com/detail.jpg'] }] }),
    }));
    const enrichedBody = await enriched.json() as { products: Array<{ imageUrl: string | null }> };
    assert.equal(enrichedBody.products[0].imageUrl, 'https://cdn.example.com/detail.jpg');

    const failed = await handleSellerProducts(request(), dependencies({
      searchProducts: searchWithoutImage,
      productDetail: async () => { throw new ShopApiError('unexpected_response'); },
    }));
    assert.equal(failed.status, 200);
    const failedBody = await failed.json() as { products: Array<{ imageUrl: string | null }> };
    assert.equal(failedBody.products[0].imageUrl, null);
  });
});
