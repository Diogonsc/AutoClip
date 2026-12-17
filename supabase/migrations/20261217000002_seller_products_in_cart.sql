-- Produtos da própria loja (Seller) no seletor "Produto com carrinho",
-- ao lado dos de afiliado, gravando a origem. Correção da reprovação da
-- avaliação do aplicativo em 2026-12-17.
alter table public.tiktok_shop_products
  add column if not exists origin text not null default 'AFFILIATE'
    check (origin in ('AFFILIATE', 'SELLER')),
  add column if not exists seller_shop_id text;
alter table public.tiktok_shop_products alter column connection_id drop not null;
create unique index if not exists tiktok_shop_products_seller_unique
  on public.tiktok_shop_products (workspace_id, external_product_id)
  where origin = 'SELLER';
grant select (origin, seller_shop_id) on public.tiktok_shop_products to authenticated;

create or replace function public.validate_shoppable_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_product_id is not null then
    if new.post_type <> 'VIDEO' then raise exception 'shoppable publication requires a video'; end if;
    if not exists (
      select 1 from public.tiktok_shop_products p
      left join public.tiktok_shop_connections c on c.id = p.connection_id
      where p.id = new.shop_product_id and p.workspace_id = new.workspace_id
        and ((p.origin = 'SELLER')
          or (p.origin = 'AFFILIATE' and c.channel_id = new.channel_id
              and c.connection_status = 'CONNECTED'))
    ) then
      raise exception 'shop product must belong to this workspace (seller) or a connected affiliate account for this channel';
    end if;
  end if;
  return new;
end; $$;
