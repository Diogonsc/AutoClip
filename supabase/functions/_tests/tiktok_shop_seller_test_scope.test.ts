import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { sellerTestScope } from '../_shared/tiktok-shop-seller-test-scope.ts';
const now = Date.parse('2026-12-05T12:00:00Z');
const workspaceId = '04ebad70-791a-418d-aa02-cb159de0ac70';
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const startsAt = '2026-12-05T11:00:00Z';
test('Seller test scope fails closed outside its fixed 24-hour maximum window', () => {
  assert.deepEqual(sellerTestScope({ workspaceId, userId, startsAt, expiresAt: '2026-12-05T13:00:00Z' }, now), { workspaceId, userId });
  for (const input of [ {}, { workspaceId, userId }, { workspaceId: 'bad', userId, startsAt, expiresAt: '2026-12-05T13:00:00Z' }, { workspaceId, userId, startsAt, expiresAt: '2026-12-05T11:59:00Z' }, { workspaceId, userId, startsAt, expiresAt: '2026-12-07T12:00:00Z' }, { workspaceId, userId, startsAt, expiresAt: 'invalid' }, { workspaceId, userId, startsAt: '2026-12-05T12:01:00Z', expiresAt: '2026-12-05T13:00:00Z' } ]) assert.equal(sellerTestScope(input, now), null);
});
