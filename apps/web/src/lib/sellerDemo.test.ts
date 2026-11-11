import { describe, expect, it } from "vitest";
import { SELLER_DEMO_REQUIRED_SCOPES, sellerDemoView, type SellerDemoScenario } from "./sellerDemo";

describe("Seller local demo model", () => {
  const workspaceA = "00000000-0000-4000-8000-0000000000aa";
  const workspaceB = "00000000-0000-4000-8000-0000000000bb";

  it("keeps every Seller state synthetic and workspace-bound", () => {
    const cases: SellerDemoScenario[] = ["DISCONNECTED", "PENDING", "CONNECTED", "DENIED", "EXPIRED", "REVOKED", "REFRESH_ERROR", "REPLAY_REJECTED", "MISSING_SCOPES"];
    for (const scenario of cases) {
      const view = sellerDemoView(workspaceA, scenario);
      expect(view.mode).toBe("DEMO");
      expect(view.workspaceId).toBe(workspaceA);
      expect(view.message).not.toBe("");
    }
    expect(sellerDemoView(workspaceA, "CONNECTED").shopLabel).not.toBe(sellerDemoView(workspaceB, "CONNECTED").shopLabel);
  });

  it("requires both Seller scopes and never exposes credential-shaped fields", () => {
    const connected = sellerDemoView(workspaceA, "CONNECTED");
    const missing = sellerDemoView(workspaceA, "MISSING_SCOPES");
    expect(connected.grantedScopes).toEqual([...SELLER_DEMO_REQUIRED_SCOPES]);
    expect(connected.missingScopes).toEqual([]);
    expect(missing.grantedScopes).toEqual(["seller.authorization.info"]);
    expect(missing.missingScopes).toEqual(["seller.product.basic"]);
    expect(Object.keys(connected).join(" ")).not.toMatch(/token|secret|service|credential/i);
  });
});
