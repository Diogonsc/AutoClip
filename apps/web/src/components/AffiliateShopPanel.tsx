import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ImageOff, RefreshCw, ShoppingCart, Users } from "lucide-react";
import { Badge, Notice } from "./ui";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { errorMessage, invokeFunction } from "../lib/api";
import {
  affiliateCallbackNotice,
  affiliateConnectionStatusLabel,
  affiliateConnectionTone,
  connectionForChannel,
  formatAffiliatePrice,
  formatCommission,
  isAllowedAffiliateAuthorizationUrl,
} from "../lib/affiliateShop";
import {
  useAffiliateConnections,
  useAffiliateProducts,
  useChannels,
} from "../lib/hooks";
import { supabase } from "../lib/supabase";
import type {
  Channel,
  TikTokShopConnection,
  TikTokShopProduct,
} from "../lib/types";

export type AffiliatePanelViewProps = {
  channels: Channel[];
  connections: TikTokShopConnection[];
  products: TikTokShopProduct[];
  canEdit: boolean;
  loading: boolean;
  loadError: string | null;
  callbackNotice: { tone: "success" | "warning" | "danger"; message: string } | null;
  actionError: string | null;
  actionMessage: string | null;
  connectingChannelId: string | null;
  syncingConnectionId: string | null;
  onConnect: (channelId: string) => void;
  onSync: (connectionId: string) => void;
};

function formatSyncedAt(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Parte visual do painel de afiliado (testável sem rede/React Query). */
export function AffiliateShopPanelView(props: AffiliatePanelViewProps) {
  const {
    channels,
    connections,
    products,
    canEdit,
    loading,
    loadError,
    callbackNotice,
    actionError,
    actionMessage,
    connectingChannelId,
    syncingConnectionId,
    onConnect,
    onSync,
  } = props;
  const channelNameByConnection = new Map(
    connections.map((connection) => [
      connection.id,
      channels.find((c) => c.id === connection.channel_id)?.display_name ??
        "Canal",
    ]),
  );

  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="size-5" aria-hidden="true" />
          <CardTitle>Produtos de afiliado</CardTitle>
          <Badge tone="warning">Depende de aprovação</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Conecte a conta de criador de cada canal, sincronize os produtos de
          outras lojas e escolha um produto ao agendar o vídeo: ele sai com o
          carrinho laranja e a sua comissão. É uma conexão separada da Seller
          acima, que só enxerga os produtos da sua própria loja.
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Notice tone="warning">
          A liberação do afiliado depende do Partner Center: a análise do app
          precisa ser aprovada e o alvo precisa incluir criadores (hoje o
          serviço está em rascunho, mirando vendedores locais). Até lá, a
          autorização pode ser negada mesmo com esta tela pronta. Além
          disso, a conta do canal precisa já estar cadastrada como conta de
          criador para divulgar produtos: se aparecer uma mensagem dizendo
          que esse cadastro ainda não foi feito, conclua o cadastro de
          criador/afiliado no app do TikTok e só depois clique em conectar
          aqui;
          sem esse cadastro nenhum produto de afiliado sincroniza.
        </Notice>
        {callbackNotice && (
          <Notice tone={callbackNotice.tone}>{callbackNotice.message}</Notice>
        )}
        {actionMessage && <Notice tone="success">{actionMessage}</Notice>}
        {actionError && <Notice tone="danger">{actionError}</Notice>}

        {loading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Carregando canais e conexão de afiliado…
          </p>
        ) : loadError ? (
          <Notice tone="danger">{loadError}</Notice>
        ) : channels.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum canal neste workspace. Conecte um canal TikTok primeiro
            para depois ligar a conta de afiliado dele.
          </p>
        ) : (
          <ul className="grid gap-3">
            {channels.map((channel) => {
              const connection = connectionForChannel(connections, channel.id);
              const status = connection?.connection_status ?? null;
              const connected = status === "CONNECTED";
              const connecting = connectingChannelId === channel.id;
              const syncing =
                connection != null && syncingConnectionId === connection.id;
              const syncedAt = formatSyncedAt(connection?.last_synced_at ?? null);
              return (
                <li
                  key={channel.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="grid min-w-0 gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <strong className="truncate text-sm">
                        {channel.display_name}
                      </strong>
                      <Badge tone={affiliateConnectionTone(status)}>
                        {status
                          ? affiliateConnectionStatusLabel[status]
                          : "Não conectado"}
                      </Badge>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {connected
                        ? syncedAt
                          ? `Produtos sincronizados em ${syncedAt}.`
                          : "Conta de afiliado conectada. Sincronize os produtos para divulgar."
                        : "Sem conta de afiliado ativa neste canal."}
                    </span>
                    {connection?.last_error_message && !connected && (
                      <span className="text-xs text-muted-foreground">
                        Último retorno: {connection.last_error_message}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {connected && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!canEdit || syncing}
                        onClick={() => connection && onSync(connection.id)}
                      >
                        <RefreshCw className="size-4" aria-hidden="true" />
                        {syncing ? "Sincronizando…" : "Sincronizar produtos"}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant={connected ? "outline" : "default"}
                      disabled={!canEdit || connecting}
                      onClick={() => onConnect(channel.id)}
                    >
                      <ShoppingCart className="size-4" aria-hidden="true" />
                      {connecting
                        ? "Conectando…"
                        : connected
                          ? "Reconectar"
                          : "Conectar afiliado"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!canEdit && !loading && (
          <p className="text-sm text-muted-foreground">
            Sem permissão para conectar ou sincronizar neste workspace.
          </p>
        )}

        {!loading && !loadError && (
          <div className="grid gap-3">
            <h3 className="text-sm font-semibold">
              Produtos sincronizados ({products.length})
            </h3>
            {products.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum produto de afiliado sincronizado ainda. Conecte a conta
                de criador de um canal e use “Sincronizar produtos”.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {products.map((product) => {
                  const price = formatAffiliatePrice(
                    product.price,
                    product.currency,
                  );
                  const commission = formatCommission(
                    product.commission_rate,
                    product.commission_amount,
                    product.currency,
                  );
                  return (
                    <li
                      key={product.id}
                      className="flex gap-3 rounded-lg border p-3"
                    >
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt=""
                          className="size-16 shrink-0 rounded-md object-cover"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground">
                          <ImageOff className="size-5" aria-hidden="true" />
                        </span>
                      )}
                      <span className="grid min-w-0 gap-1">
                        <strong className="truncate text-sm">
                          {product.title}
                        </strong>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                          {price && <span>{price}</span>}
                          {commission && (
                            <Badge tone="success">Comissão {commission}</Badge>
                          )}
                          {product.availability && (
                            <Badge tone="neutral">{product.availability}</Badge>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Canal:{" "}
                          {channelNameByConnection.get(product.connection_id) ??
                            "—"}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AffiliateShopPanel({
  workspaceId,
  canEdit,
}: {
  workspaceId: string;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const channels = useChannels(workspaceId);
  const connections = useAffiliateConnections(workspaceId);
  const products = useAffiliateProducts(workspaceId);
  const [connectingChannelId, setConnectingChannelId] = useState<string | null>(
    null,
  );
  const [syncingConnectionId, setSyncingConnectionId] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loading =
    channels.isLoading || connections.isLoading || products.isLoading;
  const loadError = channels.error ?? connections.error ?? products.error;

  async function connect(channelId: string) {
    setConnectingChannelId(channelId);
    setActionError(null);
    setActionMessage(null);
    try {
      const result = await invokeFunction<{ url?: unknown }>(
        supabase,
        "tiktok-shop",
        { action: "authorize", channel_id: channelId },
      );
      if (!isAllowedAffiliateAuthorizationUrl(result.url)) {
        throw new Error("Não foi possível iniciar a conexão de afiliado.");
      }
      window.location.assign(result.url);
    } catch (error) {
      setActionError(errorMessage(error));
      setConnectingChannelId(null);
    }
  }

  async function sync(connectionId: string) {
    setSyncingConnectionId(connectionId);
    setActionError(null);
    setActionMessage(null);
    try {
      const result = await invokeFunction<{ message?: string }>(
        supabase,
        "tiktok-shop",
        { action: "sync", connection_id: connectionId },
      );
      await Promise.all([
        qc.invalidateQueries({
          queryKey: ["affiliate-connections", workspaceId],
        }),
        qc.invalidateQueries({
          queryKey: ["affiliate-products", workspaceId],
        }),
      ]);
      setActionMessage(result.message ?? "Produtos sincronizados.");
    } catch (error) {
      setActionError(errorMessage(error));
      await qc.invalidateQueries({
        queryKey: ["affiliate-connections", workspaceId],
      });
    } finally {
      setSyncingConnectionId(null);
    }
  }

  return (
    <AffiliateShopPanelView
      channels={channels.data ?? []}
      connections={connections.data ?? []}
      products={products.data ?? []}
      canEdit={canEdit}
      loading={loading}
      loadError={
        loadError
          ? "Não foi possível carregar a conexão de afiliado. Tente recarregar a página."
          : null
      }
      callbackNotice={affiliateCallbackNotice(searchParams.get("affiliate"))}
      actionError={actionError}
      actionMessage={actionMessage}
      connectingChannelId={connectingChannelId}
      syncingConnectionId={syncingConnectionId}
      onConnect={(channelId) => void connect(channelId)}
      onSync={(connectionId) => void sync(connectionId)}
    />
  );
}
