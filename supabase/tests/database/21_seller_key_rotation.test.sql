begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id,instance_id,aud,role,email) values
 ('21000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','rotation-owner@test.invalid');
create temporary table rotation_ctx(workspace_id uuid, connection_a uuid, connection_b uuid);
insert into rotation_ctx(workspace_id) select id from public.workspaces where owner_user_id='21000000-0000-0000-0000-000000000001';
update rotation_ctx set connection_a='22000000-0000-0000-0000-000000000001',connection_b='22000000-0000-0000-0000-000000000002';
grant select on rotation_ctx to service_role;
insert into public.seller_connections(id,workspace_id,seller_open_id,user_type) select connection_a,workspace_id,'rotation-a',0 from rotation_ctx;
insert into public.seller_connections(id,workspace_id,seller_open_id,user_type) select connection_b,workspace_id,'rotation-b',0 from rotation_ctx;
insert into public.seller_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,access_expires_at,refresh_expires_at,encryption_key_version,encryption_key_id)
select connection_a,'v1:synthetic:access','v1:synthetic:refresh',now()+interval '1 day',now()+interval '2 days',1,null from rotation_ctx;
insert into public.seller_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,access_expires_at,refresh_expires_at,encryption_key_version,encryption_key_id)
select connection_b,'v1:synthetic:access-b','v1:synthetic:refresh-b',now()+interval '1 day',now()+interval '2 days',1,null from rotation_ctx;

select ok(not has_function_privilege('authenticated','public.claim_seller_credential_key_rotation(text,uuid,integer)','EXECUTE'),'authenticated cannot claim key rotation');
select ok(not has_function_privilege('anon','public.complete_seller_credential_key_rotation(uuid,uuid,bigint,bigint,text,text,text)','EXECUTE'),'anon cannot complete key rotation');
select ok(not has_function_privilege('authenticated','public.complete_seller_oauth_authorization_v2(uuid,uuid,text,text,text,text[],text,text,timestamptz,timestamptz,smallint,text)','EXECUTE'),'authenticated cannot complete keyring OAuth credentials');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is((select count(*) from public.claim_seller_credential_key_rotation('key-2026','23000000-0000-0000-0000-000000000001',1)),1::bigint,'bounded claim returns one legacy credential');
select is((public.acquire_seller_credential_refresh((select connection_a from rotation_ctx),'24000000-0000-0000-0000-000000000001')->>'state'),'BUSY','refresh is blocked while rotation lease is active');
select is(public.complete_seller_credential_key_rotation((select connection_a from rotation_ctx),'23000000-0000-0000-0000-000000000001',0,1,'key-2026','v2:key-2026:v1:iv:access','v2:key-2026:v1:iv:refresh'),false,'wrong rotation fence cannot overwrite');
select is(public.complete_seller_credential_key_rotation((select connection_a from rotation_ctx),'23000000-0000-0000-0000-000000000001',1,1,'key-2026','v2:key-2026:v1:iv:access','v2:key-2026:v1:iv:refresh'),true,'matching rotation lease updates atomically');
select is((select encryption_key_id from public.seller_credentials where connection_id=(select connection_a from rotation_ctx)),'key-2026','rotation persists explicit key id');
select is((select credential_version from public.seller_credentials where connection_id=(select connection_a from rotation_ctx)),2::bigint,'rotation increments credential version to fence stale refresh');
select is((select count(*) from public.seller_credentials where connection_id=(select connection_a from rotation_ctx) and encryption_key_id is distinct from 'key-2026'),0::bigint,'already active key is idempotently skipped');
select is((select count(*) from public.claim_seller_credential_key_rotation('key-2026','23000000-0000-0000-0000-000000000003',1)),1::bigint,'second legacy credential can be resumed in later batch');
select is(public.fail_seller_credential_key_rotation((select connection_b from rotation_ctx),'23000000-0000-0000-0000-000000000003',1,1,'DECRYPT_FAILED'),true,'decrypt failure releases only matching rotation lease');
select is((select encryption_key_id from public.seller_credentials where connection_id=(select connection_b from rotation_ctx)),null::text,'failed row retains old key id for recovery');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"21000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select throws_ok('select * from public.seller_credentials','42501',null,'authenticated cannot read rotation ciphertext');
reset role;
select * from finish();
rollback;
