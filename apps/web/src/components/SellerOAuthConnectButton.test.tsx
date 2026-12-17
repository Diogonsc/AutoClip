import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  SELLER_OAUTH_UI_ENABLED,
  SellerOAuthConnectButton,
  isAllowedSellerAuthorizationUrl,
} from "./SellerOAuthConnectButton";

describe("SellerOAuthConnectButton", () => {
  it("renders the connect button while Seller homologation is enabled", () => {
    expect(SELLER_OAUTH_UI_ENABLED).toBe(true);
    expect(renderToStaticMarkup(<SellerOAuthConnectButton workspaceId="00000000-0000-4000-8000-000000000001" canManageWorkspace />))
      .toContain("Conectar loja TikTok Shop");
    expect(renderToStaticMarkup(<SellerOAuthConnectButton workspaceId="00000000-0000-4000-8000-000000000001" />))
      .toBe("");
  });

  it("only permits the configured TikTok Shop Seller authorization URL", () => {
    expect(isAllowedSellerAuthorizationUrl("https://services.tiktokshop.com/open/authorize?service_id=trusted&state=s"))
      .toBe(true);
    expect(isAllowedSellerAuthorizationUrl("https://services.tiktokshop.com.evil.test/open/authorize"))
      .toBe(false);
    expect(isAllowedSellerAuthorizationUrl("https://services.tiktokshop.com/other"))
      .toBe(false);
    expect(isAllowedSellerAuthorizationUrl("javascript:alert(1)"))
      .toBe(false);
  });
});
