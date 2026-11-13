begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id,instance_id,aud,role,email) values
 ('31000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','telemetry-a@test.invalid'),
 ('31000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','telemetry-b@test.invalid');

select ok(not has_function_privilege('authenticated','public.record_seller_telemetry_event(uuid,text,text,text,text,integer,integer)','EXECUTE'),'authenticated cannot write telemetry');
select ok(not has_function_privilege('anon','public.purge_expired_seller_telemetry_events(integer)','EXECUTE'),'anon cannot purge telemetry');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is(public.record_seller_telemetry_event('32000000-0000-0000-0000-000000000001','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','credential_refresh','failed','remote_temporary',12,1),true,'service role persists allowlisted telemetry');
select is(public.record_seller_telemetry_event('32000000-0000-0000-0000-000000000001','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','credential_refresh','failed','remote_temporary',12,1),false,'same event id is idempotent');
select throws_ok($$select public.record_seller_telemetry_event('32000000-0000-0000-0000-000000000002','bad','credential_refresh','failed','remote_temporary',12,1)$$,'22023',null,'invalid correlation is rejected');
select throws_ok($$select public.record_seller_telemetry_event('32000000-0000-0000-0000-000000000002','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',null,'failed','remote_temporary',12,1)$$,'22023',null,'unexpected null payload is rejected');
insert into public.seller_telemetry_events(event_id,occurred_at,correlation_id,operation,outcome,category,duration_ms,expires_at) values('32000000-0000-0000-0000-000000000003',clock_timestamp()-interval '2 days','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','key_rotation','succeeded','none',1,clock_timestamp()-interval '1 second');
select is(public.purge_expired_seller_telemetry_events(1),1,'bounded retention purge removes expired event');
select is((select count(*) from public.seller_telemetry_events where event_id='32000000-0000-0000-0000-000000000003'),0::bigint,'expired telemetry is gone');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select throws_ok('select * from public.seller_telemetry_events','42501',null,'tenant A cannot read operational telemetry');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-0000-0000-000000000002","role":"authenticated"}',true);
select throws_ok('select * from public.seller_telemetry_events','42501',null,'tenant B cannot read another tenant telemetry');
reset role;
select * from finish();
rollback;
