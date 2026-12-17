import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SellerProductsPanel, formatSellerPrice } from "./SellerProductsPanel";

describe("SellerProductsPanel", () => {
  it("starts in loading state for the connected shop products", () => {
    const html = renderToStaticMarkup(
      <SellerProductsPanel workspaceId="00000000-0000-4000-8000-000000000001" />,
    );
    expect(html).toContain("Produtos da minha loja");
    expect(html).toContain("Carregando produtos da loja");
  });

  it("formats prices in pt-BR and tolerates missing values", () => {
    expect(formatSellerPrice("49.90", "BRL")).toContain("49,90");
    expect(formatSellerPrice(null, "BRL")).toBeNull();
    expect(formatSellerPrice("abc", "BRL")).toBe("abc");
  });
});
