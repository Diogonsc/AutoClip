// Lista produtos da loja Seller conectada ao workspace. O JWT do usuário é
// validado e a conexão é lida com o cliente do usuário (RLS = membership);
// credencial e shop_cipher só são lidos no backend com service_role.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { env, envOptional } from '../_shared/env.ts';
import { corsHeaders, json, parseOrigins } from '../_shared/http.ts';
import { serviceClient } from '../_shared/runtime.ts';
import { isTikTokShopEnabled } from '../_shared/tiktok-shop-availability.ts';
import { TikTokShopSellerClient, type SellerShop } from '../_shared/tiktok-shop-seller.ts';
import {
  decryptSellerCredentialWithKeyring,
  importSellerCredentialKeyringFromEnvironment,
} from '../_shared/tiktok-shop-seller-crypto.ts';
import { createSellerRefreshStore, saveSellerAuthorizedShops, type SellerOAuthRpcClient } from '../_shared/tiktok-shop-seller-persistence.ts';
import { refreshSellerCredentials } from '../_shared/tiktok-shop-seller-refresh.ts';
import { sellerTokenRequest } from '../_shared/tiktok-shop-seller-oauth.ts';
import { SELLER_REQUIRED_SCOPES } from '../_shared/tiktok-shop-seller-flow.ts';
import { handleSellerProducts } from '../_shared/tiktok-shop-seller-products.ts';
import { createSellerObservability, createSellerPersistentTelemetrySink, sellerOperationHeaders } from '../_shared/tiktok-shop-seller-observability.ts';

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): unknown };

Deno.serve(async (req) => {
  const observedAt = Date.now();
  const observability = createSellerObservability({
    request: req,
    persistentSink: createSellerPersistentTelemetrySink({
      enabled: isTikTokShopEnabled() && envOptional('TIKTOK_SHOP_TELEMETRY_PERSISTENCE_ENABLED') === 'true',
      client: { rpc: <T>(name: string, args: Record<string, unknown>) => serviceClient().rpc(name, args) as unknown as Promise<{ data: T | null; error: unknown | null }> },
    }),
  });
  const headers = corsHeaders(req.headers.get('origin'), parseOrigins(envOptional('WEB_URL')));
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...headers, ...sellerOperationHeaders(observability.correlationId) } });
  }

  let response: Response;
  const reqClone = req.clone();
  try {
    const service = serviceClient();
    const sellerRpc: SellerOAuthRpcClient = {
      rpc: <T>(name: string, arguments_: Record<string, unknown>) =>
        service.rpc(name, arguments_) as unknown as Promise<{
          data: T | null;
          error: { message?: string } | null;
        }>,
    };
    const sellerClient = (accessToken: string) => new TikTokShopSellerClient({
      appKey: env('TIKTOK_SHOP_APP_KEY'),
      appSecret: env('TIKTOK_SHOP_APP_SECRET'),
      accessToken,
    });

    response = await handleSellerProducts(req, {
      enabled: isTikTokShopEnabled(),
      observability,
      validateToken: async (token) => {
        const verified = await service.auth.getUser(token);
        return !verified.error && Boolean(verified.data.user);
      },
      connectionForUser: async (token, workspaceId) => {
        const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const result = await userClient
          .from('seller_connections')
          .select('id,seller_name,seller_region,status,connected_at')
          .eq('workspace_id', workspaceId)
          .order('connected_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (result.error || !result.data) return null;
        return {
          id: result.data.id as string,
          sellerName: (result.data.seller_name as string | null) ?? null,
          region: (result.data.seller_region as string | null) ?? null,
          status: result.data.status as string,
          connectedAt: (result.data.connected_at as string | null) ?? null,
        };
      },
      credentialForConnection: async (connectionId) => {
        const result = await service
          .from('seller_credentials')
          .select('access_token_ciphertext,access_expires_at,encryption_key_id,encryption_key_version')
          .eq('connection_id', connectionId)
          .maybeSingle();
        if (result.error || !result.data) return null;
        return {
          accessCiphertext: result.data.access_token_ciphertext as string,
          accessExpiresAt: result.data.access_expires_at as string,
          encryptionKeyId: (result.data.encryption_key_id as string | null) ?? null,
          keyVersion: result.data.encryption_key_version as number,
        };
      },
      refreshCredential: async ({ workspaceId, connectionId, accessExpiresAt, signal }) => {
        const keyring = await importSellerCredentialKeyringFromEnvironment({
          activeKeyId: envOptional('TIKTOK_SHOP_SELLER_ACTIVE_KEY_ID'),
          keyringJson: envOptional('TIKTOK_SHOP_SELLER_KEYRING'),
          legacyKey: envOptional('TIKTOK_SHOP_SELLER_TOKEN_ENCRYPTION_KEY'),
        });
        return refreshSellerCredentials({
          enabled: isTikTokShopEnabled(),
          connectionId,
          workspaceId,
          accessExpiresAt,
          keyring,
          store: createSellerRefreshStore(sellerRpc),
          marginMs: 5 * 60_000,
          signal,
          observability,
          refresh: (refreshToken, refreshSignal) => sellerTokenRequest('refresh', {
            appKey: env('TIKTOK_SHOP_APP_KEY'),
            appSecret: env('TIKTOK_SHOP_APP_SECRET'),
            value: refreshToken,
            requiredScopes: [...SELLER_REQUIRED_SCOPES],
            signal: refreshSignal,
            observability,
          }),
        });
      },
      decryptAccessToken: async ({ workspaceId, connectionId, credential }) => {
        const keyring = await importSellerCredentialKeyringFromEnvironment({
          activeKeyId: envOptional('TIKTOK_SHOP_SELLER_ACTIVE_KEY_ID'),
          keyringJson: envOptional('TIKTOK_SHOP_SELLER_KEYRING'),
          legacyKey: envOptional('TIKTOK_SHOP_SELLER_TOKEN_ENCRYPTION_KEY'),
        });
        return decryptSellerCredentialWithKeyring(
          keyring,
          credential.accessCiphertext,
          credential.encryptionKeyId,
          { workspaceId, connectionId, kind: 'access', keyVersion: credential.keyVersion },
        );
      },
      listShops: async (connectionId) => {
        const result = await service
          .from('seller_shops')
          .select('shop_id,shop_cipher,shop_name,region')
          .eq('connection_id', connectionId)
          .order('created_at', { ascending: true });
        if (result.error || !result.data) return [];
        return result.data.map((row): SellerShop => ({
          shop_id: row.shop_id as string,
          shop_cipher: row.shop_cipher as string,
          ...((row.shop_name as string | null) ? { name: row.shop_name as string } : {}),
          ...((row.region as string | null) ? { region: row.region as string } : {}),
        }));
      },
      saveShops: (workspaceId, connectionId, shops) =>
        saveSellerAuthorizedShops(sellerRpc, workspaceId, connectionId, shops),
      authorizedShops: (accessToken, signal) => sellerClient(accessToken).authorizedShops(signal),
      searchProducts: ({ accessToken, shopCipher, pageSize, pageToken, signal }) =>
        sellerClient(accessToken).searchProducts({ shopCipher, pageSize, pageToken, signal }),
      productDetail: ({ accessToken, shopCipher, productId, signal }) =>
        sellerClient(accessToken).getProduct(productId, shopCipher, signal),
    });
    // Cache dos produtos Seller em tiktok_shop_products (origin=SELLER)
    // para o seletor "Produto com carrinho" da nova publicação.
    if (response.ok) {
      try {
        const body = await response.clone().json() as {
          workspace_id?: string;
          shops?: Array<{ shop_id?: string }>;
          products?: Array<{ id: string; title: string; status: string | null; priceAmount: string | null; priceCurrency: string | null; imageUrl: string | null }>;
        };
        const reqBody = await reqClone.json().catch(() => null) as { workspace_id?: string } | null;
        const workspaceId = reqBody?.workspace_id;
        if (workspaceId && body.products?.length) {
          for (const p of body.products) {
            const row = {
              workspace_id: workspaceId, connection_id: null, origin: 'SELLER',
              seller_shop_id: body.shops?.[0]?.shop_id ?? null,
              external_product_id: p.id, title: p.title, image_url: p.imageUrl,
              currency: p.priceCurrency, price: p.priceAmount ? Number(p.priceAmount) : null,
              availability: p.status, synced_at: new Date().toISOString(),
            };
            const existing = await service.from('tiktok_shop_products').select('id')
              .eq('workspace_id', workspaceId).eq('external_product_id', p.id).eq('origin', 'SELLER').maybeSingle();
            if (existing.data) await service.from('tiktok_shop_products').update(row).eq('id', existing.data.id);
            else await service.from('tiktok_shop_products').insert(row);
          }
        }
      } catch { /* cache é best-effort; a listagem já foi entregue */ }
    }
  } catch {
    response = json({ error: 'unavailable' }, 503);
  }
  observability.emit({
    operation: 'oauth_callback',
    outcome: response.ok ? 'succeeded' : 'rejected',
    durationMs: Date.now() - observedAt,
  });
  const resultHeaders = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) resultHeaders.set(name, value);
  resultHeaders.set('cache-control', 'no-store');
  resultHeaders.set('x-correlation-id', observability.correlationId);
  return new Response(response.body, { status: response.status, headers: resultHeaders });
});
