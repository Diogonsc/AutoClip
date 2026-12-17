import { LockKeyhole, Users } from "lucide-react";
import { useCurrentWorkspace, useWorkspace } from "../auth/WorkspaceProvider";
import { SellerOAuthConnectButton } from "../components/SellerOAuthConnectButton";
import { SellerProductsPanel } from "../components/SellerProductsPanel";
import { Badge, Notice, PageHeader } from "../components/ui";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { TIKTOK_SHOP_ENABLED } from "../lib/tiktokShopAvailability";

export default function TikTokShopPage() {
  const workspace = useCurrentWorkspace();
  const { canEdit } = useWorkspace();
  return <main className="mx-auto grid w-full max-w-5xl gap-6 p-4 sm:p-6 lg:p-8"><PageHeader title="TikTok Shop" subtitle={TIKTOK_SHOP_ENABLED ? "Conecte a sua loja para ver os produtos dela. Afiliado é uma conexão separada, ainda não liberada neste app." : "Preparação local para homologação; nenhuma autorização real foi iniciada."} actions={<Badge tone={TIKTOK_SHOP_ENABLED ? "success" : "warning"}>{TIKTOK_SHOP_ENABLED ? "Homologação liberada" : "Sandbox bloqueado"}</Badge>} />
    <section className="grid gap-4" aria-labelledby="seller-store-title">
      <h2 id="seller-store-title" className="text-lg font-semibold">Minha loja (Seller)</h2>
      <Card><CardContent className="grid gap-4 pt-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="grid gap-1"><div className="flex flex-wrap items-center gap-2"><LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" /><strong>{TIKTOK_SHOP_ENABLED ? "Conexão Seller em homologação" : "Conexão Seller real indisponível"}</strong></div><p className="text-sm text-muted-foreground">{TIKTOK_SHOP_ENABLED ? "O botão inicia o fluxo OAuth do Seller com state de segurança e retorna pelo callback do AutoClipe. A autorização cobre somente os produtos da sua própria loja." : "A feature flag de backend permanece desligada até a liberação do Partner Center e uma janela de homologação aprovada."}</p></div>{TIKTOK_SHOP_ENABLED && canEdit ? <SellerOAuthConnectButton workspaceId={workspace.id} canManageWorkspace={canEdit} /> : <span className="text-sm text-muted-foreground">{canEdit ? "Conexão bloqueada por feature flag" : "Sem permissão para conectar"}</span>}</CardContent></Card>
      {!TIKTOK_SHOP_ENABLED && <Notice tone="info"><span id="seller-feature-disabled">A ação de conexão está bloqueada por feature flag. Esta tela não chama OAuth, Edge Functions ou APIs TikTok.</span></Notice>}
      {TIKTOK_SHOP_ENABLED && <SellerProductsPanel workspaceId={workspace.id} />}
    </section>
    <section className="grid gap-4" aria-labelledby="affiliate-title">
      <h2 id="affiliate-title" className="text-lg font-semibold">Afiliado</h2>
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Users className="size-5" aria-hidden="true" />
            <CardTitle>Produtos de afiliado</CardTitle>
            <Badge tone="warning">Ainda não liberado</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            Quem divulga produtos de outras lojas como afiliado usa uma conexão de criador separada, com permissões próprias do TikTok Shop. Essa conexão é diferente da autorização Seller acima, que só enxerga os produtos da sua própria loja.
          </p>
          <p className="text-sm text-muted-foreground">
            O AutoClipe ainda não tem essa integração de afiliado liberada. Quando estiver disponível, a conexão de afiliado e os produtos para divulgar vão aparecer nesta seção.
          </p>
        </CardContent>
      </Card>
    </section>
  </main>;
}
