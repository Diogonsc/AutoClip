-- pgTAP: com o afiliado reativado (20261217000001), tokens Shop continuam
-- fora do navegador: a tabela de conexões não é legível por authenticated
-- e a leitura passa só pela RPC de resumo sem tokens.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select ok(not has_table_privilege('anon', 'public.tiktok_shop_connections', 'SELECT'),
  'anon não pode ler conexões Shop nem tokens');
select ok(not has_table_privilege('authenticated', 'public.tiktok_shop_connections', 'SELECT'),
  'usuário autenticado não pode ler conexões Shop nem tokens');
select ok(has_function_privilege('authenticated', 'public.list_tiktok_shop_connections(uuid)', 'EXECUTE'),
  'usuário autenticado lista conexões só pela RPC sem tokens');
select ok(not has_column_privilege('authenticated', 'public.tiktok_shop_products', 'raw', 'SELECT'),
  'usuário autenticado não lê o payload bruto dos produtos');
select ok(has_column_privilege('authenticated', 'public.tiktok_shop_products', 'title', 'SELECT'),
  'usuário autenticado lê os produtos sincronizados (RLS por workspace)');
select ok(not has_function_privilege('authenticated', 'public.acquire_tiktok_shop_token_refresh(uuid,uuid)', 'EXECUTE'),
  'usuário autenticado não pode renovar tokens Shop');
select ok(has_function_privilege('service_role', 'public.acquire_tiktok_shop_token_refresh(uuid,uuid)', 'EXECUTE'),
  'worker pode renovar tokens Shop');
select * from finish();
rollback;
