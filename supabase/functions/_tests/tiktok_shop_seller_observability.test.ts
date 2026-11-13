import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { classifySellerFailure, createSellerLocalMetrics, createSellerObservability, createSellerPersistentTelemetrySink, sellerCorrelationId } from '../_shared/tiktok-shop-seller-observability.ts';

test('Seller observability accepts only opaque correlation ids and emits fixed sanitized fields', () => {
  const records: unknown[] = [];
  const metrics = createSellerLocalMetrics();
  const observation = createSellerObservability({
    request: new Request('https://example.invalid/?code=secret-code', { headers: { 'x-correlation-id': 'bad-token-value' } }),
    metrics, sink: (record) => records.push(record),
  });
  assert.match(observation.correlationId, /^[a-f0-9]{32}$/);
  observation.emit({ operation: 'oauth_exchange', outcome: 'failed', category: 'remote_temporary', durationMs: 12.8 });
  const serialized = JSON.stringify(records[0]);
  assert.equal(serialized.includes('secret-code'), false);
  assert.equal(serialized.includes('bad-token-value'), false);
  assert.deepEqual(metrics.snapshot(), { 'oauth_exchange:failed:remote_temporary': 1 });
});

test('Seller observability preserves a validated correlation id and redacts unknown failures', () => {
  const correlationId = 'a'.repeat(32);
  assert.equal(sellerCorrelationId(new Request('https://example.invalid', { headers: { 'x-correlation-id': correlationId } })), correlationId);
  assert.equal(classifySellerFailure(new Error('access_token=do-not-log')), 'internal');
  assert.equal(classifySellerFailure({ code: 'busy' }), 'lease_busy');
  assert.equal(classifySellerFailure({ code: 'authorization_denied' }), 'authorization_denied');
  assert.equal(classifySellerFailure({ code: 'insufficient_scope' }), 'missing_scope');
  assert.equal(classifySellerFailure({ code: 'network' }), 'remote_temporary');
});

test('persistent telemetry is bounded, idempotent and never blocks the caller', async () => {
  const calls: Record<string, unknown>[] = [];
  const sink = createSellerPersistentTelemetrySink({
    enabled: true,
    client: { async rpc(_name, args) { calls.push(args); return { data: calls.length === 1, error: null }; } },
    timeoutMs: 20,
  });
  const record = { event: 'seller.operation' as const, operation: 'credential_refresh' as const, outcome: 'failed' as const, category: 'remote_temporary' as const, correlation_id: 'a'.repeat(32), duration_ms: 3 };
  const eventId = '10000000-0000-4000-8000-000000000001';
  assert.equal(await sink.persist(record, eventId), 'written');
  assert.equal(await sink.persist(record, eventId), 'duplicate');
  assert.equal(calls.length, 2);
  assert.equal(await sink.persist({ ...record, operation: 'bad' as never }, eventId), 'failed');
  const unavailable = createSellerPersistentTelemetrySink({ enabled: true, client: { rpc: () => new Promise(() => {}) }, timeoutMs: 1 });
  assert.equal(await unavailable.persist(record, '10000000-0000-4000-8000-000000000002'), 'failed');
  let completed = false;
  const observation = createSellerObservability({ persistentSink: unavailable, sink: () => undefined });
  observation.emit({ operation: 'credential_refresh', outcome: 'succeeded' });
  completed = true;
  assert.equal(completed, true);
});
