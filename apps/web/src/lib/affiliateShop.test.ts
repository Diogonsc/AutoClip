import { describe, expect, it } from "vitest";
import {
  affiliateCallbackNotice,
  affiliateProductsForChannel,
  buildShopJobFields,
  formatCommission,
  isAllowedAffiliateAuthorizationUrl,
  isValidAnchorTitle,
  sanitizeAnchorTitle,
} from "./affiliateShop";
import type { TikTokShopConnection, TikTokShopProduct } from "./types";

const connection = (
  overrides: Partial<TikTokShopConnection>,
): TikTokShopConnection => ({
  id: "conn-1",
  workspace_id: "ws-1",
  channel_id: "channel-1",
  creator_id: null,
  shop_cipher: null,
  shop_name: null,
  connection_status: "CONNECTED",
  granted_scopes: [],
  last_synced_at: null,
  last_error_code: null,
  last_error_message: null,
  created_at: "2026-12-17T00:00:00.000Z",
  ...overrides,
});

const product = (overrides: Partial<TikTokShopProduct>): TikTokShopProduct => ({
  id: "product-1",
  workspace_id: "ws-1",
  connection_id: "conn-1",
  external_product_id: "ext-1",
  title: "Produto",
  description: null,
  image_url: null,
  detail_url: null,
  promotion_url: null,
  currency: "BRL",
  price: 49.9,
  commission_rate: 0.1,
  commission_amount: 4.99,
  availability: null,
  synced_at: "2026-12-17T00:00:00.000Z", origin: "AFFILIATE", seller_shop_id: null,
  ...overrides,
});

describe("isAllowedAffiliateAuthorizationUrl", () => {
  it("accepts only https on official TikTok Shop hosts", () => {
    expect(
      isAllowedAffiliateAuthorizationUrl(
        "https://shop.tiktok.com/alliance/creator/auth?app_key=x&state=y",
      ),
    ).toBe(true);
    expect(
      isAllowedAffiliateAuthorizationUrl("http://shop.tiktok.com/alliance/creator/auth"),
    ).toBe(false);
    expect(
      isAllowedAffiliateAuthorizationUrl("https://shop.tiktok.com.evil.example/auth"),
    ).toBe(false);
    expect(isAllowedAffiliateAuthorizationUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedAffiliateAuthorizationUrl(null)).toBe(false);
  });
});

describe("anchor title", () => {
  it("derives a valid title without punctuation, capped at 30 chars", () => {
    const title = sanitizeAnchorTitle(
      "Tênis de corrida — edição especial!!! (2026) super confortável",
    );
    expect(isValidAnchorTitle(title)).toBe(true);
    expect([...title].length).toBeLessThanOrEqual(30);
    expect(sanitizeAnchorTitle("!!!")).toBe("Confira este produto");
    expect(sanitizeAnchorTitle("Camiseta básica")).toBe("Camiseta básica");
  });

  it("mirrors the database constraint", () => {
    expect(isValidAnchorTitle("Confira agora")).toBe(true);
    expect(isValidAnchorTitle("Confira agora!")).toBe(false);
    expect(isValidAnchorTitle("")).toBe(false);
    expect(isValidAnchorTitle("a".repeat(31))).toBe(false);
  });
});

describe("formatCommission", () => {
  it("normalizes fraction and percent rates", () => {
    expect(formatCommission(0.1, null, "BRL")).toBe("10%");
    expect(formatCommission(12.5, null, "BRL")).toContain("12,5%");
    expect(formatCommission(null, 4.99, "BRL")).toContain("4,99");
    expect(formatCommission(null, null, "BRL")).toBeNull();
  });
});

describe("affiliateProductsForChannel", () => {
  it("only returns products of the channel's connected affiliate account", () => {
    const connections = [
      connection({}),
      connection({ id: "conn-2", channel_id: "channel-2" }),
    ];
    const products = [
      product({}),
      product({ id: "product-2", connection_id: "conn-2" }),
    ];
    expect(
      affiliateProductsForChannel(products, connections, "channel-1").map(
        (p) => p.id,
      ),
    ).toEqual(["product-1"]);
    expect(
      affiliateProductsForChannel(
        products,
        [connection({ connection_status: "REAUTH_REQUIRED" })],
        "channel-1",
      ),
    ).toEqual([]);
    expect(affiliateProductsForChannel(products, connections, "channel-9")).toEqual([]);
  });
});

describe("buildShopJobFields", () => {
  it("keeps the common flow intact without a product", () => {
    expect(buildShopJobFields("", "")).toEqual({
      shop_product_id: null,
      shop_anchor_title: null,
    });
    expect(buildShopJobFields("product-1", " Confira agora ")).toEqual({
      shop_product_id: "product-1",
      shop_anchor_title: "Confira agora",
    });
  });
});

describe("affiliateCallbackNotice", () => {
  it("maps callback results to pt-BR notices", () => {
    expect(affiliateCallbackNotice("connected")?.tone).toBe("success");
    expect(affiliateCallbackNotice("denied")?.tone).toBe("warning");
    expect(affiliateCallbackNotice("error")?.message).toContain("Partner Center");
    expect(affiliateCallbackNotice(null)).toBeNull();
    expect(affiliateCallbackNotice("whatever")).toBeNull();
  });
});
