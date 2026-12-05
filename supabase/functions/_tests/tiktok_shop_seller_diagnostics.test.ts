import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { createSellerObservability, createSellerPersistentTelemetrySink, isSafeSellerTelemetryRecord, type SellerLogRecord } from '../_shared/tiktok-shop-seller-observability.ts';
import { sellerTokenRequest } from '../_shared/tiktok-shop-seller-oauth.ts';
import { completeSellerOAuthCallback, type SellerOAuthPersistence } from '../_shared/tiktok-shop-seller-flow.ts';
import { importSellerCredentialKey } from '../_shared/tiktok-shop-seller-crypto.ts';

const input = { appKey: 'synthetic-key', appSecret: 'synthetic-secret', value: 'synthetic-code', requiredScopes: ['seller.authorization.info'] };
const response = { code: 0, data: { access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', access_token_expire_in: 2000000000, refresh_token_expire_in: 2000003600, open_id: 'synthetic-id', user_type: 0, granted_scopes: ['seller.authorization.info'] } };

test('fixed record rejects unknown keys, invalid status, injected stage and does not persist added diagnostics', async () => {
  const records: SellerLogRecord[] = []; const calls: Record<string, unknown>[] = [];
  const persistentSink = createSellerPersistentTelemetrySink({ enabled: true, client: { async rpc(_n, args) { calls.push(args); return { data: true, error: null }; } } });
  const obs = createSellerObservability({ correlationId: 'a'.repeat(32), sink: r => records.push(r), persistentSink });
  obs.emit({ operation: 'oauth_exchange', outcome: 'succeeded', stage: 'exchange_response', httpStatus: 200 });
  obs.emit({ operation: 'oauth_exchange', outcome: 'succeeded', stage: 'bad\r\nsecret' as never, httpStatus: 200 });
  obs.emit({ operation: 'oauth_exchange', outcome: 'succeeded', httpStatus: 600 });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(records.length, 1); assert.equal(records[0].http_status, 200);
  assert.match(records[0].timestamp_utc!, /^\d{4}-\d\d-\d\dT.*Z$/);
  assert.equal(isSafeSellerTelemetryRecord({ ...records[0], request_id: 'synthetic-token' }), false);
  assert.equal(calls.length, 0);
  obs.emit({ operation: 'oauth_exchange', outcome: 'succeeded', stage: 'exchange_validated' });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.length, 1); assert.equal('p_http_status' in calls[0], false); assert.equal('p_stage' in calls[0], false);
});

test('exchange records bounded HTTP status and validation stages, never unverified fields or secrets', async () => {
  const records: SellerLogRecord[] = []; const observability = createSellerObservability({ correlationId:'b'.repeat(32), sink: r => records.push(r) });
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({ ...response, request_id:'synthetic-token\r\ninjected', message:'synthetic-secret' }), {status:200});
  await sellerTokenRequest('exchange', {...input, observability}, fetcher, () => 10);
  assert.deepEqual(records.map(r => r.stage), ['exchange_response','user_type_validated','scopes_validated']);
  assert(records.every(r => r.correlation_id === 'b'.repeat(32))); assert.equal(records[0].http_status, 200);
  const serialized = JSON.stringify(records); for (const secret of ['synthetic-token','synthetic-secret','synthetic-code','synthetic-access','synthetic-refresh']) assert(!serialized.includes(secret));
});

test('exchange rejects network, timeout, malformed, oversized, HTTP and business failures without retry', async () => {
  const cases: Array<() => Promise<Response>> = [
    async () => { throw new Error('synthetic-secret'); },
    async () => { throw new DOMException('synthetic-secret','AbortError'); },
    async () => new Response('not json', {status:200}),
    async () => new Response('{', {status:200}),
    async () => new Response('x'.repeat(65537), {status:200}),
    async () => new Response('{}', {status:503}),
    async () => new Response(JSON.stringify({code:123,message:'synthetic-secret'}), {status:200}),
  ];
  for (const produce of cases) {
    let calls=0; const records: SellerLogRecord[]=[];
    const observability=createSellerObservability({sink:r=>records.push(r)});
    await assert.rejects(sellerTokenRequest('exchange',{...input,observability},async()=>{calls++; return await produce();},()=>10));
    assert.equal(calls,1); assert(!JSON.stringify(records).includes('synthetic-secret'));
  }
});

test('persistence failure cannot yield authorization completed, with all events correlated', async () => {
  const records: SellerLogRecord[]=[]; const observability=createSellerObservability({correlationId:'c'.repeat(32),sink:r=>records.push(r)});
  const key=await importSellerCredentialKey('MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=');
  const persistence: SellerOAuthPersistence = { async createState(){}, async claimState(){return {id:'synthetic-state-id',workspaceId:'10000000-0000-0000-0000-000000000001'};}, async failState(){}, async completeAuthorization(){throw new Error('synthetic-secret');} };
  await assert.rejects(completeSellerOAuthCallback({state:'synthetic-state',code:'synthetic-code'}, {enabled:true,persistence,encryptionKey:key,observability,exchangeCode:async()=>({accessToken:'synthetic-access',refreshToken:'synthetic-refresh',accessExpiresAt:'2033-05-18T03:33:20.000Z',refreshExpiresAt:'2033-05-18T04:33:20.000Z',openId:'synthetic-id',scopes:['seller.authorization.info','seller.product.basic']})}));
  const stages=records.map(r=>r.stage); assert(stages.includes('exchange_validated')); assert(stages.includes('persistence_started')); assert(stages.includes('persistence_rejected')); assert(stages.includes('authorization_interrupted')); assert(!stages.includes('authorization_completed'));
  assert(records.every(r=>r.correlation_id==='c'.repeat(32))); assert(!JSON.stringify(records).includes('synthetic-secret'));
});

test('telemetry sink exceptions never decide OAuth outcomes', () => {
  const obs=createSellerObservability({sink:()=>{throw new Error('synthetic-secret');},persistentSink:{persist(){throw new Error('synthetic-secret');}}});
  assert.doesNotThrow(()=>obs.emit({operation:'oauth_exchange',outcome:'started',stage:'exchange_started'}));
});

test('identity and scope rejections emit distinct stages without exposing response fields', async () => {
  for (const [data,expected] of [[{...response.data,user_type:1},'user_type_rejected'],[{...response.data,granted_scopes:[]},'scopes_rejected']] as const) {
    const records: SellerLogRecord[]=[];const observability=createSellerObservability({sink:r=>records.push(r)});
    await assert.rejects(sellerTokenRequest('exchange',{...input,observability},async()=>new Response(JSON.stringify({code:0,data})),()=>10));
    assert(records.some(r=>r.stage===expected));assert(!JSON.stringify(records).includes('synthetic-access'));
  }
});

test('oversized response rejects even if stream cancellation never settles', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new Uint8Array(65537)); },
    cancel() { return new Promise<void>(() => {}); },
  });
  const exchange = sellerTokenRequest('exchange', input, async () => new Response(stream), () => 10);
  const outcome = await Promise.race([exchange.then(() => 'accepted', () => 'rejected'), new Promise<string>(resolve => setTimeout(() => resolve('stuck'), 50))]);
  assert.equal(outcome, 'rejected');
});

test('timeout bounds stalled headers and stalled bodies without retry', async () => {
  let calls=0; let transportSignal: AbortSignal | null=null;
  await assert.rejects(sellerTokenRequest('exchange',{...input,timeoutMs:10},async (_url,opts)=>{calls++;transportSignal=opts?.signal as AbortSignal;return new Promise<Response>(()=>{});},()=>10), (e: unknown) => !!e && typeof e==='object' && 'code' in e && e.code==='network');
  assert.equal(calls,1);assert.equal(transportSignal?.aborted,true);
  let cancelled=false;
  const stalled=new ReadableStream<Uint8Array>({cancel(){cancelled=true;}});
  await assert.rejects(sellerTokenRequest('exchange',{...input,timeoutMs:10},async()=>new Response(stalled),()=>10));
  assert.equal(cancelled,true);
});

test('caller abort stops a stalled exchange and closed or failed streams fail safely', async () => {
  const controller=new AbortController(); let calls=0;
  const operation=sellerTokenRequest('exchange',{...input,signal:controller.signal,timeoutMs:200},async()=>{calls++;return new Promise<Response>(()=>{});},()=>10);
  controller.abort();
  await assert.rejects(operation,(e: unknown)=>!!e && typeof e==='object' && 'code' in e && e.code==='cancelled');assert.equal(calls,1);
  for (const stream of [new ReadableStream<Uint8Array>({start(c){c.close();}}),new ReadableStream<Uint8Array>({start(c){c.error(new Error('synthetic-secret'));}})]) {
    await assert.rejects(sellerTokenRequest('exchange',{...input,timeoutMs:100},async()=>new Response(stream),()=>10));
  }
});

test('completed streams release their lock and late timed-out responses are cancelled', async () => {
  const ok = new Response(JSON.stringify(response));
  await sellerTokenRequest('exchange', {...input, timeoutMs:100}, async () => ok, () => 10);
  assert.equal(ok.body?.locked, false);
  let finishFetch!: (response: Response) => void; let cancelled=false;
  const pending = new Promise<Response>(resolve => { finishFetch=resolve; });
  const records: SellerLogRecord[]=[];
  const observability=createSellerObservability({sink:r=>records.push(r)});
  const call = sellerTokenRequest('exchange', {...input, timeoutMs:10, observability}, async () => pending, () => 10);
  await assert.rejects(call);
  const late = new ReadableStream<Uint8Array>({cancel(){cancelled=true;return Promise.reject(new Error('synthetic-cancel-error'));}});
  finishFetch(new Response(late));
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(cancelled,true);
  assert(!records.some(r=>r.stage==='exchange_response'));
});
