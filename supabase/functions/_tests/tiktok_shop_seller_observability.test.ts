import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { classifySellerFailure, createSellerLocalMetrics, createSellerObservability, sellerCorrelationId } from '../_shared/tiktok-shop-seller-observability.ts';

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
