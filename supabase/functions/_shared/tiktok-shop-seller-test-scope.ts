// Temporary OAuth-only test scope. Shop operations and publishing remain disabled.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type SellerTestScope = { workspaceId: string; userId: string };

export function sellerTestScope(input: { workspaceId?: string; userId?: string; startsAt?: string; expiresAt?: string }, now = Date.now()): SellerTestScope | null {
  const { workspaceId, userId, startsAt, expiresAt } = input;
  if (!workspaceId || !userId || !UUID.test(workspaceId) || !UUID.test(userId) || !startsAt || !expiresAt) return null;
  const starts = Date.parse(startsAt);
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(starts) || !Number.isFinite(expires) || starts > now || expires <= now || expires <= starts || expires - starts > 24 * 60 * 60 * 1000) return null;
  return { workspaceId: workspaceId.toLowerCase(), userId: userId.toLowerCase() };
}
