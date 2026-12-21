import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import {
  mapAffiliateProducts,
  parseAffiliateNumber,
} from '../_shared/tiktok-shop-affiliate-products.ts';

const workspaceId = '10000000-0000-0000-0000-000000000001';
const connectionId = '20000000-0000-0000-0000-000000000001';
const syncedAt = '2026-12-17T12:00:00.000Z';

describe('affiliate product normalization', () => {
  it('maps scalar formats', () => {
    const [row] = mapAffiliateProducts({
      products: [{
        product_id: 'ext-1',
        title: 'Tênis',
        image_url: 'https://example.com/tenis.jpg',
        price: '199.90',
        currency: 'BRL',
        commission_rate: 0.15,
        commission_amount: '29,99',
        status: 'ACTIVATE',
      }],
    }, workspaceId, connectionId, syncedAt);
    assert.equal(row.external_product_id, 'ext-1');
    assert.equal(row.price, 199.9);
    assert.equal(row.commission_rate, 0.15);
    assert.equal(row.commission_amount, 29.99);
    assert.equal(row.image_url, 'https://example.com/tenis.jpg');
    assert.equal(row.workspace_id, workspaceId);
    assert.equal(row.connection_id, connectionId);
  });

  it('maps nested price/commission/image formats', () => {
    const [row] = mapAffiliateProducts({
      shop_products: [{
        id: 12345,
        product_name: 'Camiseta',
        main_images: [{ url_list: ['https://example.com/camiseta.jpg'] }],
        sale_price: { amount: '49,90', currency: 'BRL' },
        commission: { rate: '10%', amount: 4.99 },
        detail_link: 'https://example.com/produto',
      }],
    }, workspaceId, connectionId, syncedAt);
    assert.equal(row.external_product_id, '12345');
    assert.equal(row.title, 'Camiseta');
    assert.equal(row.price, 49.9);
    assert.equal(row.currency, 'BRL');
    assert.equal(row.commission_rate, 10);
    assert.equal(row.commission_amount, 4.99);
    assert.equal(row.image_url, 'https://example.com/camiseta.jpg');
    assert.equal(row.detail_url, 'https://example.com/produto');
  });

  it('drops rows without id and non-https urls, tolerates empty payloads', () => {
    const rows = mapAffiliateProducts({
      product_list: [
        { title: 'Sem id' },
        { product_id: 'ext-2', image_url: 'http://example.com/x.jpg' },
      ],
    }, workspaceId, connectionId, syncedAt);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].image_url, null);
    assert.equal(rows[0].title, 'Produto de afiliado');
    assert.deepEqual(mapAffiliateProducts({}, workspaceId, connectionId, syncedAt), []);
  });

  it('parses numbers defensively', () => {
    assert.equal(parseAffiliateNumber('1.234,56'.replace('.', '')), 1234.56);
    assert.equal(parseAffiliateNumber('abc'), null);
    assert.equal(parseAffiliateNumber(null), null);
    assert.equal(parseAffiliateNumber(0), 0);
  });
});
