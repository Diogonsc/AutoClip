import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SellerDemoPanel } from "./SellerDemoPanel";

describe("SellerDemoPanel", () => {
  it("labels local synthetic data, exposes accessible scenarios, and uses responsive layout", () => {
    const html = renderToStaticMarkup(<SellerDemoPanel workspaceId="00000000-0000-4000-8000-0000000000aa" workspaceName="Workspace A" />);
    expect(html).toContain("DEMO LOCAL");
    expect(html).toContain("Cenários da demonstração");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("sm:grid-cols-2");
    expect(html).toContain("Loja Seller não conectada");
    expect(html).not.toMatch(/access_token|refresh_token|app_secret|service_id/i);
  });
});
