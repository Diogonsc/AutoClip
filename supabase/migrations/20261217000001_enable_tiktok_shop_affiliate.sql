-- Reativa o fluxo de Afiliado TikTok Shop (criador), autorizado pelo
-- proprietário em 2026-12-17, revertendo o desligamento de
-- 20261104000001_disable_tiktok_shop_for_initial_launch.sql apenas para o
-- caminho de afiliado. A liberação efetiva continua dependendo do Partner
-- Center (análise do app aprovada + alvo incluindo criadores); esta
-- migration só devolve ao banco as permissões e validações originais.
--
-- Segurança mantida:
-- * `tiktok_shop_connections` continua ilegível pelo navegador (guarda
--   tokens cifrados); a leitura é só pela RPC
--   `list_tiktok_shop_connections`, que devolve o resumo sem tokens.
-- * `tiktok_shop_products` é legível por membros do workspace (RLS), mas
--   sem a coluna `raw` (payload bruto do provedor).
-- * Pedidos (`tiktok_shop_orders`) e `publication_shop_products` seguem
--   fechados: nenhum fluxo atual os usa.

-- 1. Validação de publicação com produto: volta à regra original
--    (vídeo + produto do mesmo workspace, da conexão ativa do canal).
create or replace function public.validate_shoppable_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_product_id is not null then
    if new.post_type <> 'VIDEO' then raise exception 'shoppable publication requires a video'; end if;
    if not exists (select 1 from public.tiktok_shop_products p join public.tiktok_shop_connections c on c.id = p.connection_id
      where p.id = new.shop_product_id and p.workspace_id = new.workspace_id and c.channel_id = new.channel_id
        and c.connection_status = 'CONNECTED') then
      raise exception 'shop product must belong to a connected shop account for this channel';
    end if;
  end if;
  return new;
end; $$;

create or replace function public.validate_publication_shop_product()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.publication_jobs j join public.tiktok_shop_products p on p.id = new.product_id
    where j.id = new.publication_job_id and j.workspace_id = new.workspace_id and p.workspace_id = new.workspace_id
  ) then raise exception 'publication and product must belong to the same workspace'; end if;
  return new;
end; $$;

-- 2. Fila: jobs com produto de afiliado voltam a ser reivindicáveis pelo
--    worker (que já roteia shop_product_id para tiktok-shop-publish).
--    Jobs comuns não mudam.
create or replace function public.claim_publication_jobs(p_limit integer, p_worker text)
returns setof public.publication_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with picked as (
    select j.id
    from public.publication_jobs j
    join public.workspace_settings s
      on s.workspace_id = j.workspace_id and s.auto_publish_enabled
    where j.status in ('SCHEDULED', 'RETRY_WAIT')
      and j.scheduled_at <= now()
      and coalesce(j.next_attempt_at, now()) <= now()
    order by j.scheduled_at
    limit greatest(p_limit, 0)
    for update of j skip locked
  ),
  upd as (
    update public.publication_jobs j
       set status = 'PROCESSING',
           locked_at = now(),
           locked_by = p_worker,
           next_attempt_at = null,
           attempt_count = j.attempt_count + 1
      from picked
     where j.id = picked.id
    returning j.*
  ),
  att as (
    insert into public.publication_attempts (workspace_id, publication_job_id, attempt_number)
    select u.workspace_id, u.id,
           coalesce((select max(a.attempt_number) from public.publication_attempts a
                      where a.publication_job_id = u.id), 0) + 1
    from upd u
  )
  select * from upd;
end;
$$;

create or replace function public.claim_polling_jobs(p_limit integer, p_worker text)
returns setof public.publication_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with picked as (
    select j.id
    from public.publication_jobs j
    where j.status = 'PROCESSING'
      and j.remote_publish_id is not null
      and j.locked_at is null
      and coalesce(j.next_attempt_at, now()) <= now()
    order by j.next_attempt_at nulls first
    limit greatest(p_limit, 0)
    for update of j skip locked
  ),
  upd as (
    update public.publication_jobs j
       set locked_at = now(), locked_by = p_worker
      from picked
     where j.id = picked.id
    returning j.*
  )
  select * from upd;
end;
$$;

-- 3. Permissões de tabela.
-- Navegador: só produtos sincronizados, sem `raw`; RLS
-- (shop_products_select) limita aos membros do workspace.
revoke all privileges on table public.tiktok_shop_products from public, anon, authenticated;
grant select (
  id, workspace_id, connection_id, external_product_id, title, description,
  image_url, detail_url, promotion_url, currency, price, commission_rate,
  commission_amount, availability, synced_at, created_at, updated_at
) on public.tiktok_shop_products to authenticated;

-- Backend (Edge Functions com service_role): conexões, produtos e runs de
-- sincronização. OAuth states e pedidos continuam sem acesso direto
-- (states só via RPC security definer).
grant select, insert, update, delete on table
  public.tiktok_shop_connections,
  public.tiktok_shop_products,
  public.tiktok_shop_sync_runs
to service_role;

-- Campos de Shop do job (já concedidos em 20261031000003; reafirmado).
grant insert (shop_product_id, shop_anchor_title, shop_is_ai_generated)
  on public.publication_jobs to authenticated;
grant update (shop_product_id, shop_anchor_title, shop_is_ai_generated)
  on public.publication_jobs to authenticated;

-- 4. Permissões das RPCs do fluxo de afiliado.
revoke execute on function public.assert_tiktok_shop_access(uuid, text) from public, anon;
grant execute on function public.assert_tiktok_shop_access(uuid, text) to authenticated;
revoke execute on function public.create_tiktok_shop_connection(uuid) from public, anon;
grant execute on function public.create_tiktok_shop_connection(uuid) to authenticated;
revoke execute on function public.create_tiktok_shop_oauth_state(uuid) from public, anon;
grant execute on function public.create_tiktok_shop_oauth_state(uuid) to authenticated;
revoke execute on function public.list_tiktok_shop_connections(uuid) from public, anon;
grant execute on function public.list_tiktok_shop_connections(uuid) to authenticated;

revoke execute on function public.consume_tiktok_shop_oauth_state(text) from public, anon, authenticated;
grant execute on function public.consume_tiktok_shop_oauth_state(text) to service_role;
revoke execute on function public.acquire_tiktok_shop_token_refresh(uuid, uuid) from public, anon, authenticated;
grant execute on function public.acquire_tiktok_shop_token_refresh(uuid, uuid) to service_role;
revoke execute on function public.complete_tiktok_shop_token_refresh(uuid, uuid, bigint, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.complete_tiktok_shop_token_refresh(uuid, uuid, bigint, text, text, timestamptz, timestamptz) to service_role;
revoke execute on function public.fail_tiktok_shop_token_refresh(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.fail_tiktok_shop_token_refresh(uuid, uuid, bigint) to service_role;
revoke execute on function public.save_tiktok_shop_oauth_connection(uuid, text, text, text, timestamptz, timestamptz, text[]) from public, anon, authenticated;
grant execute on function public.save_tiktok_shop_oauth_connection(uuid, text, text, text, timestamptz, timestamptz, text[]) to service_role;
