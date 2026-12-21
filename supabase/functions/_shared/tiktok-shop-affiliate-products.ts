// Normalização dos produtos de afiliado (Creator Affiliate) retornados por
// GET /affiliate_creator/202509/shop_products. O payload do provedor varia
// entre versões (preço/comissão ora escalares, ora objetos aninhados; imagem
// ora URL, ora lista), então o mapeamento aceita os formatos conhecidos sem
// inventar campos: o que não vier reconhecível fica null.

export type AffiliateProductRow = {
  workspace_id: string;
  connection_id: string;
  external_product_id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  detail_url: string | null;
  promotion_url: string | null;
  currency: string | null;
  price: number | null;
  commission_rate: number | null;
  commission_amount: number | null;
  availability: string | null;
  raw: Record<string, unknown>;
  synced_at: string;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/** Aceita número, "49.90", "49,90" e "10%" (percentual vira o número 10). */
export function parseAffiliateNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/%$/, '').trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(',') && !cleaned.includes('.')
    ? cleaned.replace(',', '.')
    : cleaned.replace(/,/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstNumber(...values: unknown[]): number | null {
  for (const value of values) {
    const parsed = parseAffiliateNumber(value);
    if (parsed != null) return parsed;
  }
  return null;
}

function httpsUrl(value: unknown): string | null {
  const candidate = text(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function imageUrl(product: Record<string, unknown>): string | null {
  const direct = httpsUrl(product.image_url) ?? httpsUrl(product.main_image_url);
  if (direct) return direct;
  const candidates: unknown[] = [
    product.image,
    product.main_image,
    ...(Array.isArray(product.images) ? product.images : []),
    ...(Array.isArray(product.main_images) ? product.main_images : []),
    ...(Array.isArray(product.image_urls) ? product.image_urls : []),
  ];
  for (const candidate of candidates) {
    const asUrl = httpsUrl(candidate);
    if (asUrl) return asUrl;
    const obj = record(candidate);
    if (!obj) continue;
    const nested = httpsUrl(obj.url) ?? httpsUrl(obj.uri) ??
      (Array.isArray(obj.url_list) ? httpsUrl(obj.url_list[0]) : null) ??
      (Array.isArray(obj.urls) ? httpsUrl(obj.urls[0]) : null);
    if (nested) return nested;
  }
  return null;
}

function moneyFields(product: Record<string, unknown>): {
  price: number | null;
  currency: string | null;
} {
  const priceObj = record(product.price) ?? record(product.sale_price) ??
    record(product.product_price);
  const price = firstNumber(
    priceObj?.amount,
    priceObj?.sale_price,
    priceObj?.value,
    product.price,
    product.sale_price,
    product.min_price,
  );
  const currency = text(product.currency) ?? text(priceObj?.currency);
  return { price, currency };
}

function commissionFields(product: Record<string, unknown>): {
  rate: number | null;
  amount: number | null;
} {
  const commission = record(product.commission) ??
    record(product.commission_info) ?? record(product.affiliate_commission);
  return {
    rate: firstNumber(
      product.commission_rate,
      commission?.rate,
      commission?.commission_rate,
      commission?.percentage,
    ),
    amount: firstNumber(
      product.commission_amount,
      commission?.amount,
      commission?.commission_amount,
      commission?.estimated_amount,
    ),
  };
}

/** Extrai a lista de produtos dos formatos de envelope conhecidos. */
export function affiliateProductList(
  data: Record<string, unknown>,
): Record<string, unknown>[] {
  const list = [data.products, data.shop_products, data.product_list]
    .find(Array.isArray) as unknown[] | undefined;
  return (list ?? []).map(record).filter(
    (row): row is Record<string, unknown> => row != null,
  );
}

export function mapAffiliateProducts(
  data: Record<string, unknown>,
  workspaceId: string,
  connectionId: string,
  syncedAt: string,
): AffiliateProductRow[] {
  return affiliateProductList(data)
    .map((product) => {
      const { price, currency } = moneyFields(product);
      const commission = commissionFields(product);
      return {
        workspace_id: workspaceId,
        connection_id: connectionId,
        external_product_id: text(product.product_id) ?? text(product.id) ?? '',
        title: text(product.title) ?? text(product.product_name) ??
          text(product.name) ?? 'Produto de afiliado',
        description: text(product.description),
        image_url: imageUrl(product),
        detail_url: httpsUrl(product.detail_link) ?? httpsUrl(product.detail_url),
        promotion_url: httpsUrl(product.promotion_link) ??
          httpsUrl(product.promotion_url),
        currency,
        price,
        commission_rate: commission.rate,
        commission_amount: commission.amount,
        availability: text(product.status) ?? text(product.availability),
        raw: product,
        synced_at: syncedAt,
      };
    })
    .filter((product) => product.external_product_id);
}
