-- pgTAP: afiliado reativado em 20261217000001 (autorização do proprietário
-- em 2026-12-17), revertendo o desligamento do lançamento inicial só para
-- o caminho de afiliado. Tokens seguem backend-only; pedidos seguem fechados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select ok(not has_table_privilege('anon', 'public.tiktok_shop_connections', 'SELECT'), 'anon cannot read Shop connections');
select ok(not has_table_privilege('authenticated', 'public.tiktok_shop_connections', 'SELECT'), 'authenticated cannot read Shop connections (tokens)');
select ok(has_table_privilege('service_role', 'public.tiktok_shop_connections', 'SELECT'), 'service_role client can read Shop connections for Edge Functions');
select ok(has_column_privilege('authenticated', 'public.tiktok_shop_products', 'title', 'SELECT'), 'authenticated can read synced affiliate products');
select ok(not has_table_privilege('authenticated', 'public.tiktok_shop_orders', 'SELECT'), 'authenticated cannot read Shop orders');
select ok(has_function_privilege('authenticated', 'public.create_tiktok_shop_connection(uuid)', 'EXECUTE'), 'authenticated can create Shop connection');
select ok(has_function_privilege('authenticated', 'public.create_tiktok_shop_oauth_state(uuid)', 'EXECUTE'), 'authenticated can start Shop OAuth');
select ok(has_function_privilege('authenticated', 'public.list_tiktok_shop_connections(uuid)', 'EXECUTE'), 'authenticated can list Shop connections via safe RPC');
select ok(has_function_privilege('service_role', 'public.consume_tiktok_shop_oauth_state(text)', 'EXECUTE'), 'Shop callback can consume OAuth state');
select ok(has_function_privilege('service_role', 'public.acquire_tiktok_shop_token_refresh(uuid,uuid)', 'EXECUTE'), 'Shop token refresh RPC is available to worker');
select ok(has_function_privilege('service_role', 'public.save_tiktok_shop_oauth_connection(uuid,text,text,text,timestamptz,timestamptz,text[])', 'EXECUTE'), 'Shop token persistence RPC is available to callback');

select ok(pg_get_functiondef('public.claim_publication_jobs(integer,text)'::regprocedure) !~* 'shop_product_id is null', 'publication claim includes Shop jobs');
select ok(pg_get_functiondef('public.claim_polling_jobs(integer,text)'::regprocedure) !~* 'shop_product_id is null', 'polling claim includes Shop jobs');
select ok(pg_get_functiondef('public.validate_shoppable_publication()'::regprocedure) ~ 'connected shop account', 'publication trigger validates affiliate product ownership');
select ok(pg_get_functiondef('public.validate_publication_shop_product()'::regprocedure) ~ 'same workspace', 'Shop association trigger validates workspace');

select * from finish();
rollback;
