import { isUuid, json } from './http.ts';
import { tikTokShopUnavailableResponse } from './tiktok-shop-availability.ts';
import { ShopApiError, type SellerShop, type SearchProductsResult } from './tiktok-shop-seller.ts';
import { classifySellerFailure, type SellerObservability } from './tiktok-shop-seller-observability.ts';
import { SellerRefreshError } from './tiktok-shop-seller-refresh.ts';

export type SellerConnectionSummary = {
  id: string;
  sellerName: string | null;
  region: string | null;
  status: string;
  connectedAt: string | null;
};

export type SellerCredentialSummary = {
  accessCiphertext: string;
  accessExpiresAt: string;
  encryptionKeyId: string | null;
  keyVersion: number;
};

export type SellerProductsDependencies = {
  enabled: boolean;
  validateToken(token: string): Promise<boolean>;
  /** User-scoped read: RLS proves workspace membership. Null = no connection visible. */
  connectionForUser(token: string, workspaceId: string): Promise<SellerConnectionSummary | null>;
  credentialForConnection(connectionId: string): Promise<SellerCredentialSummary | null>;
  /** Renews the credential when expired/expiring; resolves fresh|refreshed. */
  refreshCredential?(input: {
    workspaceId: string;
    connectionId: string;
    accessExpiresAt: string;
    signal?: AbortSignal;
  }): Promise<'fresh' | 'refreshed'>;
  decryptAccessToken(input: {
    workspaceId: string;
    connectionId: string;
    credential: SellerCredentialSummary;
  }): Promise<string>;
  listShops(connectionId: string): Promise<SellerShop[]>;
  saveShops(workspaceId: string, connectionId: string, shops: SellerShop[]): Promise<number>;
  authorizedShops(accessToken: string, signal?: AbortSignal): Promise<SellerShop[]>;
  searchProducts(input: {
    accessToken: string;
    shopCipher: string;
    pageSize: number;
    pageToken?: string;
    signal?: AbortSignal;
  }): Promise<SearchProductsResult>;
  /** Best-effort image enrichment: Search Products omits main_images. */
  productDetail?(input: {
    accessToken: string;
    shopCipher: string;
    productId: string;
    signal?: AbortSignal;
  }): Promise<Record<string, unknown>>;
  observability?: SellerObservability;
  now?: () => number;
};

export type NormalizedSellerProduct = {
  id: string;
  title: string;
  status: string | null;
  priceAmount: string | null;
  priceCurrency: string | null;
  imageUrl: string | null;
  stock: number | null;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function firstSku(product: Record<string, unknown>): Record<string, unknown> | null {
  const skus = Array.isArray(product.skus) ? product.skus : [];
  return record(skus[0]);
}

function productPrice(product: Record<string, unknown>): { amount: string | null; currency: string | null } {
  const sku = firstSku(product);
  const price = record(sku?.price) ?? record(product.price);
  const amount = text(price?.sale_price) ?? text(price?.tax_exclusive_price)
    ?? text(price?.original_price) ?? text(price?.amount)
    ?? (typeof price?.sale_price === 'number' ? String(price.sale_price) : null);
  return { amount, currency: text(price?.currency) };
}

function httpsUrl(value: unknown): string | null {
  const url = text(value);
  // Only https image URLs cross to the browser.
  return url && url.startsWith('https://') ? url : null;
}

/** First https URL inside a string, string array, or image object. */
function imageValueUrl(value: unknown): string | null {
  const direct = httpsUrl(value);
  if (direct) return direct;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = imageValueUrl(entry);
      if (found) return found;
    }
    return null;
  }
  const image = record(value);
  if (!image) return null;
  // Get Product detail shape: { urls, thumb_urls, uri }; camelCase variants
  // appear in some TikTok Shop payloads/docs.
  return imageValueUrl(image.urls) ?? imageValueUrl(image.thumb_urls)
    ?? imageValueUrl(image.thumbUrls) ?? httpsUrl(image.url)
    ?? httpsUrl(image.image_url) ?? httpsUrl(image.imageUrl)
    ?? httpsUrl(image.uri);
}

export function productImage(product: Record<string, unknown>): string | null {
  // Search Products (202502) normally omits images; the handler enriches
  // from Get Product detail. Accept every plausible provider shape anyway.
  const fromProduct = imageValueUrl(product.main_images)
    ?? imageValueUrl(product.mainImages)
    ?? imageValueUrl(product.images)
    ?? imageValueUrl(product.image_urls)
    ?? imageValueUrl(product.imageUrls)
    ?? httpsUrl(product.image_url)
    ?? httpsUrl(product.imageUrl)
    ?? httpsUrl(product.thumbnail_url)
    ?? httpsUrl(product.thumbnailUrl);
  if (fromProduct) return fromProduct;
  const skus = Array.isArray(product.skus) ? product.skus : [];
  for (const skuValue of skus) {
    const sku = record(skuValue);
    if (!sku) continue;
    const fromSku = imageValueUrl(sku.sku_img) ?? imageValueUrl(sku.skuImg)
      ?? imageValueUrl(sku.image) ?? imageValueUrl(sku.images)
      ?? httpsUrl(sku.image_url) ?? httpsUrl(sku.imageUrl);
    if (fromSku) return fromSku;
  }
  return null;
}

function productStock(product: Record<string, unknown>): number | null {
  const skus = Array.isArray(product.skus) ? product.skus : [];
  let total: number | null = null;
  for (const skuValue of skus) {
    const sku = record(skuValue);
    const inventory = Array.isArray(sku?.inventory) ? sku.inventory : [];
    for (const entryValue of inventory) {
      const entry = record(entryValue);
      const quantity = entry?.quantity;
      if (typeof quantity === 'number' && Number.isFinite(quantity)) {
        total = (total ?? 0) + quantity;
      }
    }
  }
  return total;
}

/** Allowlist normalization: token, cipher and raw provider payload never leave. */
export function normalizeSellerProduct(value: unknown): NormalizedSellerProduct | null {
  const product = record(value);
  if (!product) return null;
  const id = text(product.id) ?? (typeof product.id === 'number' ? String(product.id) : null);
  if (!id) return null;
  const price = productPrice(product);
  return {
    id,
    title: text(product.title) ?? text(product.name) ?? 'Produto sem título',
    status: text(product.status),
    priceAmount: price.amount,
    priceCurrency: price.currency,
    imageUrl: productImage(product),
    stock: productStock(product),
  };
}

function bearerToken(value: string | null): string | null {
  const match = value?.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

function pageSize(value: unknown): number {
  const n = Number(value ?? 20);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 20;
}

/**
 * Authenticated Seller products endpoint. Lists products of the workspace's
 * own connected shop only; affiliate/creator products are a separate flow
 * this app does not hold scopes for.
 */
export async function handleSellerProducts(
  request: Request,
  dependencies: SellerProductsDependencies,
): Promise<Response> {
  if (!dependencies.enabled) return tikTokShopUnavailableResponse();
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = bearerToken(request.headers.get('authorization'));
  if (!token || !(await dependencies.validateToken(token))) {
    return json({ error: 'unauthorized' }, 401);
  }

  const body = await request.json().catch(() => null) as {
    workspace_id?: unknown;
    page_size?: unknown;
    page_token?: unknown;
    shop_id?: unknown;
    resync?: unknown;
  } | null;
  if (!isUuid(body?.workspace_id)) return json({ error: 'invalid_request' }, 400);
  const workspaceId = body.workspace_id;

  try {
    const connection = await dependencies.connectionForUser(token, workspaceId);
    if (!connection) {
      return json({ connected: false, connection: null, shops: [], products: [], next_page_token: null, total_count: null });
    }
    const connectionView = {
      seller_name: connection.sellerName,
      region: connection.region,
      status: connection.status,
      connected_at: connection.connectedAt,
    };
    if (connection.status !== 'CONNECTED') {
      return json({ error: 'reauth_required', connected: true, connection: connectionView }, 409);
    }

    let credential = await dependencies.credentialForConnection(connection.id);
    const now = dependencies.now ?? Date.now;
    if (!credential) {
      return json({ error: 'reauth_required', connected: true, connection: connectionView }, 409);
    }
    if (Date.parse(credential.accessExpiresAt) <= now() + 5 * 60_000) {
      // Access tokens live ~7 days; renew through the refresh lease/fencing
      // RPCs (v2 contract persists the new encryption_key_id) instead of
      // asking the seller to reauthorize. Any refresh failure falls back to
      // a generic reauth_required without leaking provider/DB details.
      if (!dependencies.refreshCredential) {
        return json({ error: 'reauth_required', connected: true, connection: connectionView }, 409);
      }
      try {
        await dependencies.refreshCredential({
          workspaceId,
          connectionId: connection.id,
          accessExpiresAt: credential.accessExpiresAt,
          signal: request.signal,
        });
      } catch (error) {
        if (error instanceof SellerRefreshError && error.code === 'busy') {
          return json({ error: 'refresh_in_progress', connected: true, connection: connectionView }, 409);
        }
        return json({ error: 'reauth_required', connected: true, connection: connectionView }, 409);
      }
      credential = await dependencies.credentialForConnection(connection.id);
      if (!credential || Date.parse(credential.accessExpiresAt) <= now()) {
        return json({ error: 'reauth_required', connected: true, connection: connectionView }, 409);
      }
    }
    const accessToken = await dependencies.decryptAccessToken({
      workspaceId,
      connectionId: connection.id,
      credential,
    });

    let shops = await dependencies.listShops(connection.id);
    if (shops.length === 0 || body.resync === true) {
      // On-demand resync covers connections authorized before shop sync
      // existed (seller_shops empty) and the explicit refresh action.
      const remote = await dependencies.authorizedShops(accessToken, request.signal);
      if (remote.length > 0) {
        await dependencies.saveShops(workspaceId, connection.id, remote);
        shops = remote;
      }
      dependencies.observability?.emit({ operation: 'oauth_callback', outcome: 'succeeded', count: shops.length });
    }
    if (shops.length === 0) {
      return json({ error: 'no_authorized_shop', connected: true, connection: connectionView, shops: [], products: [] }, 409);
    }

    const requestedShopId = text(body.shop_id);
    const shop = shops.find((candidate) => candidate.shop_id === requestedShopId) ?? shops[0];
    const result = await dependencies.searchProducts({
      accessToken,
      shopCipher: shop.shop_cipher,
      pageSize: pageSize(body.page_size),
      pageToken: text(body.page_token) ?? undefined,
      signal: request.signal,
    });
    const products = result.products
      .map(normalizeSellerProduct)
      .filter((product): product is NormalizedSellerProduct => product !== null);
    if (dependencies.productDetail) {
      // Enrich missing images from Get Product detail; a detail failure
      // keeps the product listed with imageUrl null instead of failing all.
      await Promise.all(products.map(async (product) => {
        if (product.imageUrl) return;
        try {
          const detail = await dependencies.productDetail!({
            accessToken,
            shopCipher: shop.shop_cipher,
            productId: product.id,
            signal: request.signal,
          });
          product.imageUrl = productImage(detail);
        } catch {
          // Listing stays available without the image.
        }
      }));
    }

    return json({
      connected: true,
      connection: connectionView,
      // Shop id/name/region are display data; the cipher stays backend-only.
      shops: shops.map((candidate) => ({
        shop_id: candidate.shop_id,
        name: candidate.name ?? null,
        region: candidate.region ?? null,
      })),
      shop_id: shop.shop_id,
      products,
      next_page_token: result.next_page_token ?? null,
      total_count: result.total_count ?? null,
    });
  } catch (error) {
    dependencies.observability?.emit({
      operation: 'oauth_callback',
      outcome: 'failed',
      category: classifySellerFailure(error),
    });
    if (error instanceof ShopApiError) {
      if (error.code === 'unauthorized' || error.code === 'forbidden') {
        return json({ error: 'reauth_required' }, 409);
      }
      if (error.code === 'rate_limited') return json({ error: 'rate_limited' }, 429);
      return json({ error: 'products_unavailable' }, 502);
    }
    return json({ error: 'products_unavailable' }, 502);
  }
}
