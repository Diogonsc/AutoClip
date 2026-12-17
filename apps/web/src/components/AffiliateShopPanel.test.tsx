import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AffiliateShopPanelView,
  type AffiliatePanelViewProps,
} from "./AffiliateShopPanel";
import type { Channel, TikTokShopConnection, TikTokShopProduct } from "../lib/types";

const channel = {
  id: "channel-1",
  workspace_id: "ws-1",
  display_name: "Canal Principal",
  connection_status: "CONNECTED",
} as Channel;

const connection: TikTokShopConnection = {
  id: "conn-1",
  workspace_id: "ws-1",
  channel_id: "channel-1",
  creator_id: null,
  shop_cipher: null,
  shop_name: null,
  connection_status: "CONNECTED",
  granted_scopes: [],
  last_synced_at: "2026-12-17T12:00:00.000Z",
  last_error_code: null,
  last_error_message: null,
  created_at: "2026-12-17T00:00:00.000Z",
};

const product: TikTokShopProduct = {
  id: "product-1",
  workspace_id: "ws-1",
  connection_id: "conn-1",
  external_product_id: "ext-1",
  title: "Tênis de corrida",
  description: null,
  image_url: "https://example.com/tenis.jpg",
  detail_url: null,
  promotion_url: null,
  currency: "BRL",
  price: 199.9,
  commission_rate: 0.15,
  commission_amount: 29.99,
  availability: "ACTIVATE",
  synced_at: "2026-12-17T12:00:00.000Z", origin: "AFFILIATE", seller_shop_id: null,
};

function render(overrides: Partial<AffiliatePanelViewProps> = {}) {
  return renderToStaticMarkup(
    <AffiliateShopPanelView
      channels={[channel]}
      connections={[]}
      products={[]}
      canEdit
      loading={false}
      loadError={null}
      callbackNotice={null}
      actionError={null}
      actionMessage={null}
      connectingChannelId={null}
      syncingConnectionId={null}
      onConnect={() => {}}
      onSync={() => {}}
      {...overrides}
    />,
  );
}

describe("AffiliateShopPanelView", () => {
  it("shows the Partner Center approval warning and connect action", () => {
    const html = render();
    expect(html).toContain("Produtos de afiliado");
    expect(html).toContain("Partner Center");
    expect(html).toContain("análise do app");
    expect(html).toContain("Canal Principal");
    expect(html).toContain("Não conectado");
    expect(html).toContain("Conectar afiliado");
    expect(html).toContain("Nenhum produto de afiliado sincronizado ainda");
  });

  it("shows connected status, sync action and product with commission", () => {
    const html = render({ connections: [connection], products: [product] });
    expect(html).toContain("Conectado");
    expect(html).toContain("Sincronizar produtos");
    expect(html).toContain("Reconectar");
    expect(html).toContain("Tênis de corrida");
    expect(html).toContain("199,90");
    expect(html).toContain("Comissão 15%");
    expect(html).toContain("29,99");
  });

  it("shows loading and error states", () => {
    expect(render({ loading: true })).toContain(
      "Carregando canais e conexão de afiliado",
    );
    expect(render({ loadError: "Falha ao carregar." })).toContain(
      "Falha ao carregar.",
    );
  });

  it("hides actions without edit permission", () => {
    const html = render({ canEdit: false, connections: [connection] });
    expect(html).toContain("Sem permissão para conectar ou sincronizar");
    expect(html).toContain("disabled");
  });
});
