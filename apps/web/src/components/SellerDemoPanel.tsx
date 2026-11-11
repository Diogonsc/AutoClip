import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleX, Clock3, RefreshCw, ShieldAlert, Store } from "lucide-react";
import { Badge, Notice } from "./ui";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { cn } from "@/lib/utils";
import { SELLER_DEMO_REQUIRED_SCOPES, sellerDemoView, type SellerDemoScenario } from "@/lib/sellerDemo";

const scenarios: Array<{ value: SellerDemoScenario; label: string }> = [
  { value: "DISCONNECTED", label: "Desconectada" }, { value: "PENDING", label: "Pendente" }, { value: "CONNECTED", label: "Conectada" }, { value: "DENIED", label: "Recusada" }, { value: "EXPIRED", label: "Expirada" }, { value: "REVOKED", label: "Revogada" }, { value: "REFRESH_ERROR", label: "Erro de refresh" }, { value: "REPLAY_REJECTED", label: "Replay rejeitado" }, { value: "MISSING_SCOPES", label: "Escopos ausentes" },
];
function tone(s: SellerDemoScenario): "success" | "warning" | "danger" | "info" | "neutral" { if (s === "CONNECTED") return "success"; if (s === "PENDING") return "info"; if (s === "DISCONNECTED") return "neutral"; return s === "MISSING_SCOPES" || s === "EXPIRED" ? "warning" : "danger"; }
function Icon({ scenario }: { scenario: SellerDemoScenario }) { const props = { className: "size-5", "aria-hidden": true as const }; if (scenario === "CONNECTED") return <CheckCircle2 {...props} />; if (scenario === "PENDING") return <Clock3 {...props} />; if (scenario === "REFRESH_ERROR") return <RefreshCw {...props} />; if (scenario === "REPLAY_REJECTED") return <ShieldAlert {...props} />; if (scenario === "DISCONNECTED") return <Store {...props} />; if (scenario === "MISSING_SCOPES" || scenario === "EXPIRED") return <AlertTriangle {...props} />; return <CircleX {...props} />; }

/** State is React-memory only: no client/API/storage import is permitted. */
export function SellerDemoPanel({ workspaceId, workspaceName }: { workspaceId: string; workspaceName: string }) {
  const [scenario, setScenario] = useState<SellerDemoScenario>("DISCONNECTED");
  const view = sellerDemoView(workspaceId, scenario);
  return <section className="grid gap-4" aria-labelledby="seller-demo-title">
    <Notice tone="warning"><strong>DEMO LOCAL</strong> — dados sintéticos, isolados do workspace atual e mantidos somente nesta tela. Não há token, serviço TikTok, conexão real ou persistência.</Notice>
    <Card><CardHeader className="gap-2"><div className="flex flex-wrap items-center gap-2"><CardTitle id="seller-demo-title">Prévia da conexão Seller</CardTitle><Badge tone="warning">DEMO</Badge></div><p className="text-sm text-muted-foreground">Workspace de revisão: {workspaceName}</p></CardHeader>
      <CardContent className="grid gap-5"><div className="flex flex-wrap gap-2" aria-label="Cenários da demonstração">{scenarios.map((item) => <Button key={item.value} type="button" size="sm" variant={scenario === item.value ? "default" : "outline"} aria-pressed={scenario === item.value} onClick={() => setScenario(item.value)}>{item.label}</Button>)}</div>
        <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start" aria-live="polite"><div className="flex min-w-0 gap-3"><div className={cn("grid size-10 shrink-0 place-items-center rounded-full", tone(view.scenario) === "success" ? "bg-success/10 text-success" : "bg-secondary text-secondary-foreground")}><Icon scenario={view.scenario} /></div><div className="grid min-w-0 gap-1"><strong>{view.shopLabel ?? "Loja Seller não conectada"}</strong><p className="text-sm text-muted-foreground">{view.message}</p></div></div><Badge tone={tone(view.scenario)}>{scenarios.find((item) => item.value === view.scenario)?.label}</Badge></div>
        <div className="grid gap-3 sm:grid-cols-2"><div className="grid gap-2 rounded-lg bg-secondary/45 p-3"><strong className="text-sm">Escopos concedidos</strong>{view.grantedScopes.length ? view.grantedScopes.map((scope) => <code className="text-xs" key={scope}>{scope}</code>) : <span className="text-sm text-muted-foreground">Nenhum escopo concedido.</span>}</div><div className="grid gap-2 rounded-lg bg-secondary/45 p-3"><strong className="text-sm">Escopos ausentes</strong>{view.missingScopes.length ? view.missingScopes.map((scope) => <code className="text-xs" key={scope}>{scope}</code>) : <span className="text-sm text-muted-foreground">Todos os escopos mínimos estão presentes.</span>}</div></div>
        <p className="text-xs text-muted-foreground">Escopos mínimos avaliados: {SELLER_DEMO_REQUIRED_SCOPES.join(" e ")}.</p>
      </CardContent></Card>
  </section>;
}
