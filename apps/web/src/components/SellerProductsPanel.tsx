import { useCallback, useEffect, useState } from "react";
import { ImageOff, RefreshCw, Store } from "lucide-react";
import { Badge, Notice } from "./ui";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { invokeFunction } from "../lib/api";
import { supabase } from "../lib/supabase";

export type SellerProductView = {
  id: string;
  title: string;
  status: string | null;
  priceAmount: string | null;
  priceCurrency: string | null;
  imageUrl: string | null;
  stock: number | null;
};

type SellerProductsResponse = {
  connected: boolean;
  connection: { seller_name: string | null; region: string | null; status: string } | null;
  shops?: Array<{ shop_id: string; name: string | null; region: string | null }>;
  products: SellerProductView[];
  next_page_token: string | null;
  total_count: number | null;
};

export function formatSellerPrice(amount: string | null, currency: string | null): string | null {
  if (!amount) return null;
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currency ?? "BRL",
    }).format(value);
  } catch {
    return `${currency ?? ""} ${amount}`.trim();
  }
}

type PanelState =
  | { kind: "loading" }
  | { kind: "disconnected" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: SellerProductsResponse };

export function SellerProductsPanel({ workspaceId }: { workspaceId: string }) {
  const [state, setState] = useState<PanelState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (resync: boolean) => {
    const data = await invokeFunction<SellerProductsResponse>(
      supabase,
      "tiktok-shop-seller-products",
      { workspace_id: workspaceId, page_size: 20, ...(resync ? { resync: true } : {}) },
    );
    if (!data.connected) {
      setState({ kind: "disconnected" });
      return;
    }
    setState({ kind: "ready", data });
  }, [workspaceId]);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    load(false).catch(() => {
      if (!cancelled) {
        setState({
          kind: "error",
          message: "Não foi possível carregar os produtos da loja. Se a conexão expirou, reconecte a loja e tente novamente.",
        });
      }
    });
    return () => { cancelled = true; };
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      await load(true);
    } catch {
      setState({
        kind: "error",
        message: "Não foi possível atualizar os produtos da loja. Tente novamente em instantes.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  async function loadMore() {
    if (state.kind !== "ready" || !state.data.next_page_token) return;
    setLoadingMore(true);
    try {
      const data = await invokeFunction<SellerProductsResponse>(
        supabase,
        "tiktok-shop-seller-products",
        { workspace_id: workspaceId, page_size: 20, page_token: state.data.next_page_token },
      );
      setState({
        kind: "ready",
        data: { ...data, products: [...state.data.products, ...data.products] },
      });
    } catch {
      setState({
        kind: "error",
        message: "Não foi possível carregar mais produtos. Tente novamente em instantes.",
      });
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="grid gap-4" aria-labelledby="seller-products-title">
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Store className="size-5" aria-hidden="true" />
              <CardTitle id="seller-products-title">Produtos da minha loja</CardTitle>
              {state.kind === "ready" && <Badge tone="success">Loja conectada</Badge>}
            </div>
            {(state.kind === "ready" || state.kind === "error") && (
              <Button type="button" size="sm" variant="outline" onClick={() => void refresh()} disabled={refreshing}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {refreshing ? "Atualizando…" : "Atualizar"}
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Produtos reais da loja autorizada neste workspace, buscados na API do TikTok Shop.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4">
          {state.kind === "loading" && (
            <p className="text-sm text-muted-foreground" role="status">Carregando produtos da loja…</p>
          )}
          {state.kind === "disconnected" && (
            <p className="text-sm text-muted-foreground">
              Nenhuma loja conectada neste workspace. Use o botão “Conectar loja TikTok Shop” acima para autorizar a sua loja e ver os produtos aqui.
            </p>
          )}
          {state.kind === "error" && <Notice tone="danger">{state.message}</Notice>}
          {state.kind === "ready" && state.data.products.length === 0 && (
            <p className="text-sm text-muted-foreground">
              A loja está conectada, mas nenhum produto foi retornado. Lojas de desenvolvimento podem não ter produtos cadastrados.
            </p>
          )}
          {state.kind === "ready" && state.data.products.length > 0 && (
            <>
              <ul className="grid gap-3 sm:grid-cols-2">
                {state.data.products.map((product) => {
                  const price = formatSellerPrice(product.priceAmount, product.priceCurrency);
                  return (
                    <li key={product.id} className="flex gap-3 rounded-lg border p-3">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt=""
                          className="size-16 shrink-0 rounded-md object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground">
                          <ImageOff className="size-5" aria-hidden="true" />
                        </span>
                      )}
                      <span className="grid min-w-0 gap-1">
                        <strong className="truncate text-sm">{product.title}</strong>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                          {price && <span>{price}</span>}
                          {product.status && <Badge tone="neutral">{product.status}</Badge>}
                          {product.stock !== null && <span>Estoque: {product.stock}</span>}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {state.data.next_page_token && (
                <div>
                  <Button type="button" size="sm" variant="outline" onClick={() => void loadMore()} disabled={loadingMore}>
                    {loadingMore ? "Carregando…" : "Carregar mais produtos"}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
