/** Local review data: no API, storage or credential fields are allowed here. */
export const SELLER_DEMO_REQUIRED_SCOPES = ["seller.authorization.info", "seller.product.basic"] as const;

export type SellerDemoScenario = "DISCONNECTED" | "PENDING" | "CONNECTED" | "DENIED" | "EXPIRED" | "REVOKED" | "REFRESH_ERROR" | "REPLAY_REJECTED" | "MISSING_SCOPES";
export type SellerDemoView = { mode: "DEMO"; workspaceId: string; shopLabel: string | null; scenario: SellerDemoScenario; grantedScopes: string[]; missingScopes: string[]; message: string };

const messages: Record<SellerDemoScenario, string> = {
  DISCONNECTED: "Nenhuma loja Seller está conectada neste workspace.",
  PENDING: "A autorização está aguardando retorno do TikTok Shop.",
  CONNECTED: "A loja sintética está conectada apenas para revisão da interface.",
  DENIED: "A autorização foi recusada no cenário de demonstração.",
  EXPIRED: "A autorização de demonstração expirou e exige nova conexão.",
  REVOKED: "A autorização de demonstração foi revogada pelo Seller.",
  REFRESH_ERROR: "A atualização de credenciais falhou no cenário de demonstração.",
  REPLAY_REJECTED: "Uma repetição de callback foi rejeitada no cenário de demonstração.",
  MISSING_SCOPES: "A concessão de demonstração não contém todos os escopos mínimos.",
};
const suffix = (id: string) => id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase() || "LOCAL";

/** Synthetic display-only data, deterministically isolated by active workspace id. */
export function sellerDemoView(workspaceId: string, scenario: SellerDemoScenario): SellerDemoView {
  const grantedScopes = scenario === "CONNECTED" ? [...SELLER_DEMO_REQUIRED_SCOPES] : scenario === "MISSING_SCOPES" ? [SELLER_DEMO_REQUIRED_SCOPES[0]] : [];
  return { mode: "DEMO", workspaceId, scenario, shopLabel: scenario === "CONNECTED" || scenario === "MISSING_SCOPES" ? `Loja Demo BR · ${suffix(workspaceId)}` : null, grantedScopes, missingScopes: SELLER_DEMO_REQUIRED_SCOPES.filter((scope) => !grantedScopes.includes(scope)), message: messages[scenario] };
}
