import { LockKeyhole } from "lucide-react";
import { useCurrentWorkspace, useWorkspace } from "../auth/WorkspaceProvider";
import { SellerDemoPanel } from "../components/SellerDemoPanel";
import { SellerOAuthConnectButton } from "../components/SellerOAuthConnectButton";
import { Badge, Notice, PageHeader } from "../components/ui";
import { Card, CardContent } from "../components/ui/card";
import { TIKTOK_SHOP_ENABLED } from "../lib/tiktokShopAvailability";

export default function TikTokShopPage() {
  const workspace = useCurrentWorkspace();
  const { canEdit } = useWorkspace();
  return <main className="mx-auto grid w-full max-w-5xl gap-6 p-4 sm:p-6 lg:p-8"><PageHeader title="TikTok Shop Seller" subtitle={TIKTOK_SHOP_ENABLED ? "Homologação Seller liberada: conecte a loja de desenvolvimento para validar o fluxo OAuth." : "Preparação local para homologação; nenhuma autorização real foi iniciada."} actions={<Badge tone={TIKTOK_SHOP_ENABLED ? "success" : "warning"}>{TIKTOK_SHOP_ENABLED ? "Homologação liberada" : "Sandbox bloqueado"}</Badge>} />
    <Card><CardContent className="grid gap-4 pt-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="grid gap-1"><div className="flex flex-wrap items-center gap-2"><LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" /><strong>{TIKTOK_SHOP_ENABLED ? "Conexão Seller em homologação" : "Conexão Seller real indisponível"}</strong></div><p className="text-sm text-muted-foreground">{TIKTOK_SHOP_ENABLED ? "O botão inicia o fluxo OAuth do Seller com state de segurança e retorna pelo callback do AutoClipe." : "A feature flag de backend permanece desligada até a liberação do Partner Center e uma janela de homologação aprovada."}</p></div>{TIKTOK_SHOP_ENABLED && canEdit ? <SellerOAuthConnectButton workspaceId={workspace.id} canManageWorkspace={canEdit} /> : <span className="text-sm text-muted-foreground">{canEdit ? "Conexão bloqueada por feature flag" : "Sem permissão para conectar"}</span>}</CardContent></Card>
    {!TIKTOK_SHOP_ENABLED && <Notice tone="info"><span id="seller-feature-disabled">A ação de conexão está bloqueada por feature flag. Esta tela não chama OAuth, Edge Functions ou APIs TikTok.</span></Notice>}
    <SellerDemoPanel workspaceId={workspace.id} workspaceName={workspace.name} />
  </main>;
}
