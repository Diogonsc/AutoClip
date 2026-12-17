/**
 * Seller homologation enabled by explicit owner authorization on 2026-12-17,
 * after the development shop authorization succeeded in Partner Center.
 * No request, database row, or client config can change this decision.
 */
export const TIKTOK_SHOP_ENABLED = true;

export function isTikTokShopEnabled(): boolean {
  return TIKTOK_SHOP_ENABLED;
}

export function tikTokShopUnavailableResponse(headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('content-type', 'application/json; charset=utf-8');
  responseHeaders.set('cache-control', 'no-store');
  return new Response(JSON.stringify({ error: 'feature_unavailable' }), {
    status: 404,
    headers: responseHeaders,
  });
}
