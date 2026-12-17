import type {
  ShopConnectionStatus,
  TikTokShopConnection,
  TikTokShopProduct,
} from "./types";

/**
 * Helpers puros do fluxo de Afiliado TikTok Shop (criador que divulga
 * produtos de outras lojas). A conexão de afiliado é separada da Seller:
 * ela vive em `tiktok_shop_connections` (uma por canal) e os produtos
 * sincronizados em `tiktok_shop_products`.
 */

/** Hosts aceitos para a URL de autorização do criador retornada pela Edge Function. */
const AFFILIATE_AUTHORIZE_HOSTS = new Set([
  "shop.tiktok.com",
  "services.tiktokshop.com",
]);

/**
 * Rejeita uma resposta comprometida/proxy da Edge Function antes de navegar:
 * só aceita HTTPS nos hosts oficiais de autorização do TikTok Shop.
 */
export function isAllowedAffiliateAuthorizationUrl(
  value: unknown,
): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" && AFFILIATE_AUTHORIZE_HOSTS.has(url.hostname)
    );
  } catch {
    return false;
  }
}

/** Limite do título da âncora (carrinho) imposto pelo banco/API: 1–30, sem pontuação. */
export const SHOP_ANCHOR_TITLE_MAX = 30;

const PUNCTUATION_OR_SYMBOL = /[\p{P}\p{S}]/u;

/** Espelha a constraint `publication_jobs_shop_anchor_check`. */
export function isValidAnchorTitle(value: string): boolean {
  const trimmed = value.trim();
  const length = [...trimmed].length;
  return (
    length >= 1 &&
    length <= SHOP_ANCHOR_TITLE_MAX &&
    !PUNCTUATION_OR_SYMBOL.test(trimmed)
  );
}

/**
 * Deriva um título de âncora válido a partir do título do produto:
 * remove pontuação/símbolos, colapsa espaços e corta em 30 caracteres
 * sem partir no meio de uma palavra quando possível.
 */
export function sanitizeAnchorTitle(title: string): string {
  const cleaned = title
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Confira este produto";
  const chars = [...cleaned];
  if (chars.length <= SHOP_ANCHOR_TITLE_MAX) return cleaned;
  const cut = chars.slice(0, SHOP_ANCHOR_TITLE_MAX).join("");
  const lastSpace = cut.lastIndexOf(" ");
  const shortened = (lastSpace >= 10 ? cut.slice(0, lastSpace) : cut).trim();
  return shortened || "Confira este produto";
}

export function formatAffiliatePrice(
  price: number | string | null,
  currency: string | null,
): string | null {
  if (price == null || price === "") return null;
  const value = typeof price === "number" ? price : Number(price);
  if (!Number.isFinite(value)) return String(price);
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currency ?? "BRL",
    }).format(value);
  } catch {
    return `${currency ?? ""} ${value.toFixed(2)}`.trim();
  }
}

/**
 * Comissão para exibição. A API pode mandar a taxa como fração (0.1)
 * ou percentual (10); normaliza para percentual.
 */
export function formatCommission(
  rate: number | string | null,
  amount: number | string | null,
  currency: string | null,
): string | null {
  const parts: string[] = [];
  const rateValue = rate == null || rate === "" ? NaN : Number(rate);
  if (Number.isFinite(rateValue) && rateValue > 0) {
    const percent = rateValue <= 1 ? rateValue * 100 : rateValue;
    parts.push(
      `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(percent)}%`,
    );
  }
  const amountLabel = formatAffiliatePrice(amount, currency);
  if (amountLabel) parts.push(amountLabel);
  return parts.length ? parts.join(" · ") : null;
}

export const affiliateConnectionStatusLabel: Record<
  ShopConnectionStatus,
  string
> = {
  PENDING_AUTH: "Aguardando autorização",
  CONNECTED: "Conectado",
  REAUTH_REQUIRED: "Reconectar necessário",
  ERROR: "Erro na conexão",
  REVOKED: "Revogado",
};

export function affiliateConnectionTone(
  status: ShopConnectionStatus | null,
): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "CONNECTED":
      return "success";
    case "PENDING_AUTH":
    case "REAUTH_REQUIRED":
      return "warning";
    case "ERROR":
    case "REVOKED":
      return "danger";
    default:
      return "neutral";
  }
}

/** Mensagem exibida ao voltar do callback OAuth (`?affiliate=...`). */
export function affiliateCallbackNotice(
  value: string | null,
): { tone: "success" | "warning" | "danger"; message: string } | null {
  switch (value) {
    case "connected":
      return {
        tone: "success",
        message:
          "Conta de afiliado conectada. Sincronize os produtos para começar a divulgar.",
      };
    case "denied":
      return {
        tone: "warning",
        message: "A autorização de afiliado foi cancelada ou negada no TikTok Shop.",
      };
    case "invalid_state":
      return {
        tone: "danger",
        message:
          "O retorno da autorização expirou ou não foi reconhecido. Tente conectar novamente.",
      };
    case "error":
      return {
        tone: "danger",
        message:
          "Não foi possível concluir a conexão de afiliado. Verifique a liberação do app no Partner Center e tente novamente.",
      };
    default:
      return null;
  }
}

/** Conexão de afiliado de um canal (única por workspace+canal), se existir. */
export function connectionForChannel(
  connections: TikTokShopConnection[],
  channelId: string,
): TikTokShopConnection | null {
  return connections.find((c) => c.channel_id === channelId) ?? null;
}

/**
 * Produtos que podem entrar numa publicação do canal: sincronizados da
 * conexão de afiliado daquele canal e com a conexão ativa. É a mesma regra
 * do trigger `validate_shoppable_publication` no banco.
 */
export function affiliateProductsForChannel(
  products: TikTokShopProduct[],
  connections: TikTokShopConnection[],
  channelId: string,
): TikTokShopProduct[] {
  const connection = connectionForChannel(connections, channelId);
  if (!connection || connection.connection_status !== "CONNECTED") return [];
  return products.filter((p) => p.origin !== "SELLER" && p.connection_id === connection.id);
}

/** Produtos da própria loja (Seller) do workspace, para o mesmo seletor. */
export function sellerProducts(products: TikTokShopProduct[]): TikTokShopProduct[] {
  return products.filter((p) => p.origin === "SELLER");
}

export function productOriginLabel(p: TikTokShopProduct): string {
  return p.origin === "SELLER" ? "Minha loja" : "Afiliado";
}

/**
 * Campos de Shop gravados no job. Sem produto, ambos vão nulos e o job
 * segue o fluxo comum de publicação, intacto.
 */
export function buildShopJobFields(
  productId: string,
  anchorTitle: string,
): { shop_product_id: string | null; shop_anchor_title: string | null } {
  if (!productId) return { shop_product_id: null, shop_anchor_title: null };
  return {
    shop_product_id: productId,
    shop_anchor_title: anchorTitle.trim(),
  };
}
