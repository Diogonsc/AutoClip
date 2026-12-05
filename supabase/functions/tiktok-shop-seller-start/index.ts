// Seller OAuth start is intentionally separate from Creator Affiliate and
// Content Posting. It accepts only a user JWT plus an authorized workspace.
import { env, envOptional } from '../_shared/env.ts';
import { corsHeaders, parseOrigins } from '../_shared/http.ts';
import { rpcAsUser, serviceClient } from '../_shared/runtime.ts';
import { isTikTokShopEnabled } from '../_shared/tiktok-shop-availability.ts';
import { createSellerOAuthPersistence, type SellerOAuthRpcClient } from '../_shared/tiktok-shop-seller-persistence.ts';
import { handleSellerOAuthStart } from '../_shared/tiktok-shop-seller-start-handler.ts';
import { createSellerObservability, createSellerPersistentTelemetrySink, sellerOperationHeaders } from '../_shared/tiktok-shop-seller-observability.ts';
import { sellerTestScope } from '../_shared/tiktok-shop-seller-test-scope.ts';

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): unknown };

Deno.serve(async (req) => {
  const testScope = sellerTestScope({ workspaceId: envOptional('TIKTOK_SHOP_SELLER_TEST_WORKSPACE_ID'), userId: envOptional('TIKTOK_SHOP_SELLER_TEST_USER_ID'), startsAt: envOptional('TIKTOK_SHOP_SELLER_TEST_STARTS_AT'), expiresAt: envOptional('TIKTOK_SHOP_SELLER_TEST_EXPIRES_AT') });
  const observedAt = Date.now();
  const observability = createSellerObservability({
    request: req,
    // The persistence path is explicitly off unless both deployment gates are
    // enabled. Its best-effort sink can never affect the OAuth start response.
    persistentSink: createSellerPersistentTelemetrySink({
      enabled: isTikTokShopEnabled() && envOptional('TIKTOK_SHOP_TELEMETRY_PERSISTENCE_ENABLED') === 'true',
      client: { rpc: <T>(name: string, args: Record<string, unknown>) => serviceClient().rpc(name, args) as unknown as Promise<{ data: T | null; error: unknown | null }> },
    }),
  });
  // This exact loopback origin is accepted only during the scoped test window;
  // arbitrary websites never receive CORS access to the OAuth start endpoint.
  const origins = parseOrigins(envOptional('WEB_URL'));
  if (testScope) origins.push('http://127.0.0.1:5179');
  const headers = corsHeaders(req.headers.get('origin'), origins);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, ...sellerOperationHeaders(observability.correlationId) } });
  let response: Response;
  try {
    response = await handleSellerOAuthStart(req, {
      enabled: isTikTokShopEnabled() || Boolean(testScope),
      testWorkspaceId: isTikTokShopEnabled() ? undefined : testScope?.workspaceId,
      validateToken: async (token) => {
        // Verify expiry/signature before the user-scoped database RPC. The
        // returned identity is never accepted as workspace authority.
        const verified = await serviceClient().auth.getUser(token);
        return !verified.error && Boolean(verified.data.user) && (isTikTokShopEnabled() || verified.data.user?.id.toLowerCase() === testScope?.userId);
      },
      persistenceForUser: (token) => {
        const userRpc: SellerOAuthRpcClient = {
          rpc: <T>(name: string, arguments_: Record<string, unknown>) =>
            rpcAsUser(`Bearer ${token}`, name, arguments_) as unknown as Promise<{
              data: T | null;
              error: { message?: string } | null;
            }>,
        };
        return createSellerOAuthPersistence(userRpc, userRpc);
      },
      serviceId: () => env('TIKTOK_SHOP_SELLER_SERVICE_ID'),
    });
  } catch {
    response = new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'content-type': 'application/json' } });
  }
  const category = response.status === 503 ? (isTikTokShopEnabled() ? 'configuration' : 'feature_disabled')
    : response.status === 401 ? 'unauthorized' : response.status >= 400 ? 'invalid_request' : 'none';
  observability.emit({ operation: 'oauth_start', outcome: response.ok ? 'succeeded' : 'rejected', category, durationMs: Date.now() - observedAt });

  const resultHeaders = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) resultHeaders.set(name, value);
  resultHeaders.set('cache-control', 'no-store');
  resultHeaders.set('x-correlation-id', observability.correlationId);
  return new Response(response.body, { status: response.status, headers: resultHeaders });
});
