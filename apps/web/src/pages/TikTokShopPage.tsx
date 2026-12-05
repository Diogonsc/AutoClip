import { LockKeyhole } from "lucide-react";
import { useCurrentWorkspace, useWorkspace } from "../auth/WorkspaceProvider";
import { SellerDemoPanel } from "../components/SellerDemoPanel";
import { SellerOAuthConnectButton, isSellerTestWorkspace } from "../components/SellerOAuthConnectButton";
import { Badge, Notice, PageHeader } from "../components/ui";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { TIKTOK_SHOP_ENABLED } from "../lib/tiktokShopAvailability";

export default function TikTokShopPage() {
  const workspace = useCurrentWorkspace();
  const { canEdit, isOwner } = useWorkspace();
  const testEnabled = isSellerTestWorkspace(workspace.id) && isOwner;
  return <main className="mx-auto grid w-full max-w-5xl gap-6 p-4 sm:p-6 lg:p-8"><PageHeader title="TikTok Shop Seller" subtitle={testEnabled ? "Conexão de teste para a loja de desenvolvimento." : "Preparação local para homologação; nenhuma autorização real foi iniciada."} actions={<Badge tone="warning">{testEnabled ? "Teste controlado" : "Sandbox bloqueado"}</Badge>} />
    {testEnabled ? <Card><CardContent className="grid gap-4 pt-6"><p>Conecte somente a loja de desenvolvimento do TikTok Shop. A publicação Seller continua indisponível.</p><SellerOAuthConnectButton workspaceId={workspace.id} canManageWorkspace={isOwner} /></CardContent></Card> : <>
    <Card><CardContent className="grid gap-4 pt-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="grid gap-1"><div className="flex flex-wrap items-center gap-2"><LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" /><strong>Conexão Seller real indisponível</strong></div><p className="text-sm text-muted-foreground">A feature flag de backend permanece desligada até a liberação do Partner Center e uma janela de homologação aprovada.</p></div><Button type="button" disabled aria-describedby="seller-feature-disabled">{canEdit ? "Conectar loja TikTok Shop" : "Sem permissão para conectar"}</Button></CardContent></Card>
    {!TIKTOK_SHOP_ENABLED && <Notice tone="info"><span id="seller-feature-disabled">A ação de conexão está bloqueada por feature flag. Esta tela não chama OAuth, Edge Functions ou APIs TikTok.</span></Notice>}
    </>}
    <SellerDemoPanel workspaceId={workspace.id} workspaceName={workspace.name} />
  </main>;
}
