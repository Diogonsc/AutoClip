"""Synthetic Seller PostgreSQL tests. Docker network none; creates only owned ephemeral container.

Not a full Supabase stack: auth.users/auth.uid/auth.role are synthetic. Run from repo root.
"""
import subprocess,uuid,time,pathlib,re,sys,json,concurrent.futures
n='autoclip-seller-1d-'+uuid.uuid4().hex[:12]
created=False
def run(cmd,**kw):return subprocess.run(cmd,capture_output=True,text=True,timeout=kw.pop('timeout',30),**kw)
def sql(s):return run(['docker','exec','-i',n,'psql','-U','supabase_admin','-d','postgres','-X','-v','ON_ERROR_STOP=1','-qAt'],input=s)
try:
 context=run(['docker','context','show']); endpoint=run(['docker','context','inspect',context.stdout.strip(),'--format','{{json .Endpoints.docker.Host}}'])
 if context.returncode or endpoint.returncode or not json.loads(endpoint.stdout).startswith('unix:///'): raise RuntimeError('Docker must use a local Unix socket')
 p=run(['docker','run','-d','--rm','--pull','never','--network','none','--name',n,'-e','POSTGRES_PASSWORD=synthetic-only-disposable','-v',str(pathlib.Path.cwd())+':/workspace:ro','public.ecr.aws/supabase/postgres:17.6.1.167'])
 if p.returncode:print('container start failed');sys.exit(1)
 created=True
 net=run(['docker','inspect','--format','{{json .NetworkSettings.Networks}}',n]);print('Network isolation:',net.stdout.strip(),flush=True)
 networks=json.loads(net.stdout); assert set(networks)=={'none'} and not networks['none'].get('Gateway') and not networks['none'].get('IPAddress'), 'network isolation failed'
 for _ in range(120):
  logs=run(['docker','logs',n]);out=logs.stdout+logs.stderr
  if 'PostgreSQL init process complete' in out:break
  time.sleep(.5)
 else:print('init timeout');sys.exit(1)
 setup="""create schema if not exists extensions; create schema if not exists auth; create table if not exists auth.users(id uuid primary key,instance_id uuid,aud text,role text,email text,raw_user_meta_data jsonb default '{}'::jsonb); create or replace function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claims'',true)::jsonb->>''sub'','''')::uuid'; create or replace function auth.role() returns text language sql stable as 'select current_setting(''request.jwt.claims'',true)::jsonb->>''role'''; grant usage on schema auth to anon,authenticated,service_role; alter default privileges in schema public grant all on tables to service_role;"""
 q=sql(setup)
 if q.returncode:print('SETUP:',q.stderr[-1400:]);sys.exit(2)
 files=[pathlib.Path('supabase/migrations/20261020000001_schema.sql'),pathlib.Path('supabase/migrations/20261020000002_rls.sql')]+sorted(pathlib.Path('supabase/migrations').glob('2026110[89]*.sql'))+sorted(pathlib.Path('supabase/migrations').glob('2026111[012]*.sql'))
 for f in files:
  q=sql(f.read_text())
  if q.returncode: print('MIGRATION ERROR',f.name,q.stderr[-1200:]);sys.exit(3)
 print('Applied isolated baseline + Seller migrations:',len(files),flush=True)
 q=sql("select p.proname||'|'||p.prosecdef::text||'|'||coalesce(array_to_string(p.proconfig,','),'') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '%seller%' order by 1;")
 print('Seller RPC security metadata:',q.stdout.strip(),flush=True)
 assert q.returncode==0 and q.stdout.strip(), 'missing Seller RPC catalog'
 assert all(row.endswith('|true|search_path=""') for row in q.stdout.strip().splitlines()), 'unsafe Seller RPC configuration'
 for f in sorted(pathlib.Path('supabase/tests/database').glob('2[012]_seller*.test.sql'))+list(pathlib.Path('supabase/tests/database').glob('19_seller*.test.sql')):
  q=sql('set search_path=public,extensions;\n'+f.read_text());oks=len(re.findall(r'^ok \d+',q.stdout,re.M));bad=len(re.findall(r'^not ok \d+',q.stdout,re.M));print('pgTAP',f.name,'pass',oks,'fail',bad,'exit',q.returncode,flush=True)
  if q.returncode or bad or not re.search(r'^1\.\.'+str(oks)+r'$',q.stdout,re.M): raise RuntimeError('pgTAP failure: '+q.stderr[-900:]+' '+q.stdout[-700:])
 # Hold the actual workspace-A Start transaction open until workspace-B succeeds
 # and a competing workspace-A session is proven blocked. Synchronize via
 # pg_locks; the bounded sleep holds the transaction but does not prove readiness.
 fixture="""insert into auth.users(id,instance_id,aud,role,email) values
 ('93000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','tenant-a@test.invalid'),
 ('93000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','tenant-b@test.invalid');"""
 q=sql(fixture)
 if q.returncode: raise RuntimeError('multi-tenant fixture failed '+q.stderr[-500:])
 q=sql("select owner_user_id||'|'||id from public.workspaces where owner_user_id in ('93000000-0000-0000-0000-000000000001','93000000-0000-0000-0000-000000000002') order by owner_user_id;")
 ws=dict(line.split('|') for line in q.stdout.splitlines() if '|' in line)
 a='93000000-0000-0000-0000-000000000001';b='93000000-0000-0000-0000-000000000002'
 if q.returncode or a not in ws or b not in ws: raise RuntimeError('workspace identities missing')
 q=sql("insert into public.workspace_members(workspace_id,user_id,role) values ('"+ws[b]+"','"+a+"','EDITOR');")
 if q.returncode:raise RuntimeError('cross-workspace member fixture failed')
 a_sql="begin; set local application_name='seller_e2e_holder'; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\""+a+"\",\"role\":\"authenticated\"}',true); select public.create_seller_oauth_state('"+ws[a]+"',repeat('1',64)); select pg_sleep(8); commit;"
 def holder_lock():
  return sql("select count(*) from pg_locks l join pg_stat_activity s on s.pid=l.pid where s.application_name='seller_e2e_holder' and l.locktype='advisory' and l.granted;")
 def make_state(user,workspace,digit):
  return sql("begin; set local lock_timeout='500ms'; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\""+user+"\",\"role\":\"authenticated\"}',true); select public.create_seller_oauth_state('"+workspace+"',repeat('"+digit+"',64)); commit;")
 with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
  holder=pool.submit(sql,a_sql)
  deadline=time.monotonic()+12
  while time.monotonic()<deadline:
   locks=holder_lock()
   if locks.returncode==0 and locks.stdout.strip().isdigit() and int(locks.stdout.strip())>0:break
   if holder.done():raise RuntimeError('holder terminated before acquiring lock')
   time.sleep(.05)
  else:raise RuntimeError('session A advisory lock not observed')
  other=make_state(a,ws[b],'2')
  locks=holder_lock()
  if locks.returncode or not locks.stdout.strip().isdigit() or int(locks.stdout.strip())<1:raise RuntimeError('holder not locked after workspace B completed')
  same=make_state(a,ws[a],'3')
  if other.returncode or same.returncode==0 or 'lock timeout' not in same.stderr: raise RuntimeError('workspace lock isolation failed: '+other.stderr[-300:]+' '+same.stderr[-300:])
  print('Workspace concurrency: A lock held; B committed; same A blocked (lock_timeout); advisory lock verified',flush=True)
  if holder.result(timeout=15).returncode:raise RuntimeError('holder session failed')
 same_after=make_state(a,ws[a],'3')
 if same_after.returncode==0 or 'seller authorization already pending' not in same_after.stderr:raise RuntimeError('same-workspace serialization invariant failed')
 print('Same workspace after commit: duplicate rejected',flush=True)
 q=sql("delete from public.workspace_members where workspace_id='"+ws[b]+"' and user_id='"+a+"';")
 if q.returncode:raise RuntimeError('cross-workspace member fixture cleanup failed')
 # Each identity can read its own Seller connection but not the other tenant.
 q=sql("insert into public.seller_connections(id,workspace_id,seller_open_id,user_type) values ('93000000-0000-0000-0000-000000000011','"+ws[a]+"','tenant-a',0),('93000000-0000-0000-0000-000000000012','"+ws[b]+"','tenant-b',0);")
 if q.returncode:raise RuntimeError('tenant connection setup failed '+q.stderr[-500:])
 q=sql("begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\""+a+"\",\"role\":\"authenticated\"}',true); select count(*) from public.seller_connections where workspace_id='"+ws[a]+"'; select count(*) from public.seller_connections where workspace_id='"+ws[b]+"'; rollback;")
 counts=[v for v in q.stdout.splitlines() if v in ('0','1')]
 if q.returncode or counts!=['1','0']: raise RuntimeError('cross-tenant RLS check failed')
 q=sql("begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\""+b+"\",\"role\":\"authenticated\"}',true); select count(*) from public.seller_connections where workspace_id='"+ws[b]+"'; select count(*) from public.seller_connections where workspace_id='"+ws[a]+"'; rollback;")
 counts=[v for v in q.stdout.splitlines() if v in ('0','1')]
 if q.returncode or counts!=['1','0']: raise RuntimeError('reverse cross-tenant RLS check failed')
 print('Workspace Seller RLS: A and B each see own=1 other=0',flush=True)
 for script in ['scripts/test_seller_oauth_start_concurrency.sh','scripts/test_seller_key_rotation_concurrency.sh']:
  q=run(['docker','exec','-e','AUTOCLIP_LOCAL_DB_URL=postgresql://supabase_admin@/postgres?host=/var/run/postgresql',n,'bash','/workspace/'+script],timeout=25)
  print('Concurrency',script,'exit',q.returncode, q.stdout.strip(),q.stderr[-500:].strip(),flush=True)
  if q.returncode: raise RuntimeError('concurrency test failed')
 # Claim exactly one state with independent sessions, followed by replay rejection.
 import concurrent.futures
 q=sql("insert into auth.users(id,instance_id,aud,role,email) values ('91000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000000','authenticated','authenticated','claim-race@test.invalid'); insert into public.seller_oauth_states(workspace_id,initiated_by,state_hash,expires_at) select id,'91000000-0000-0000-0000-000000000011',repeat('d',64),now()+interval '10 minutes' from public.workspaces where owner_user_id='91000000-0000-0000-0000-000000000011';")
 if q.returncode: raise RuntimeError('claim race setup error '+q.stderr[-500:])
 claim="begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select (public.claim_seller_oauth_state(repeat('d',64))).status; select pg_sleep(0.5); commit;"
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: results=list(pool.map(sql,[claim,claim]))
 print('Concurrent claim success/failure:',sum(x.returncode==0 for x in results),sum(x.returncode!=0 for x in results),'replay rejected:',any('invalid or consumed' in x.stderr for x in results),flush=True)
 assert sum(x.returncode==0 for x in results)==1 and any('invalid or consumed' in x.stderr for x in results), 'claim race failed'
 # Refresh lease: two sessions race, stale fence/version cannot write.
 setup_refresh="""insert into auth.users(id,instance_id,aud,role,email) values ('91000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000000','authenticated','authenticated','refresh-race@test.invalid'); insert into public.seller_connections(id,workspace_id,seller_open_id,user_type) select '91000000-0000-0000-0000-000000000022',id,'seller-synthetic',0 from public.workspaces where owner_user_id='91000000-0000-0000-0000-000000000021'; insert into public.seller_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,access_expires_at,refresh_expires_at) values ('91000000-0000-0000-0000-000000000022','synthetic-access','synthetic-refresh',now()+interval '1 day',now()+interval '2 days');"""
 q=sql(setup_refresh)
 if q.returncode: raise RuntimeError('refresh setup failed '+q.stderr[-500:])
 def acquire(worker):
  return sql("begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select public.acquire_seller_credential_refresh('91000000-0000-0000-0000-000000000022','"+worker+"')->>'state'; select pg_sleep(0.5); commit;")
 workers=['91000000-0000-0000-0000-000000000023','91000000-0000-0000-0000-000000000024']
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: acquired=list(pool.map(acquire,workers))
 states=[x for r in acquired for x in r.stdout.splitlines() if x in ('ACQUIRED','BUSY')]
 winner=workers[next((i for i,r in enumerate(acquired) if 'ACQUIRED' in r.stdout),0)]
 def cas(fence,version):
  return sql("begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select public.complete_seller_credential_refresh_v2('91000000-0000-0000-0000-000000000022','"+winner+"',"+str(fence)+","+str(version)+",null,'v1:synthetic:access','v1:synthetic:refresh',now()+interval '1 day',now()+interval '2 days'); commit;")
 stale_f=cas(0,1); stale_v=cas(1,0); correct=cas(1,1); version=sql("select credential_version from public.seller_credentials where connection_id='91000000-0000-0000-0000-000000000022';")
 def result(r):return next((x for x in r.stdout.splitlines() if x in ('t','f')),'ERROR')
 print('Refresh lease states:',','.join(sorted(states)),'stale fence/version:',result(stale_f),result(stale_v),'matching CAS:',result(correct),'version:',version.stdout.strip(),flush=True)
 assert sorted(states)==['ACQUIRED','BUSY'] and [result(stale_f),result(stale_v),result(correct)]==['f','f','t'] and version.stdout.strip()=='2', 'refresh race failed'

 # Independent concurrent retries use the same synthetic telemetry event ID.
 telemetry="begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select public.record_seller_telemetry_event('34000000-0000-4000-8000-000000000001','cccccccccccccccccccccccccccccccc','credential_refresh','failed','remote_temporary',1,1); select pg_sleep(0.5); commit;"
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: attempts=list(pool.map(sql,[telemetry,telemetry]))
 vals=sorted([v for r in attempts for v in r.stdout.splitlines() if v in ('t','f')]);count=sql("select count(*) from public.seller_telemetry_events where event_id='34000000-0000-4000-8000-000000000001';")
 print('Telemetry concurrent values:',','.join(vals),'rows:',count.stdout.strip(),flush=True)
 assert all(r.returncode==0 for r in attempts) and vals==['f','t'] and count.stdout.strip()=='1', 'telemetry race failed'

finally:
 if created:
  run(['docker','rm','-f',n]);print('Owned disposable container removed',flush=True)
