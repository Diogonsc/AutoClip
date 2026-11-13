export type SellerOperation =
  | 'oauth_start' | 'oauth_callback' | 'oauth_exchange' | 'credential_persist'
  | 'credential_refresh' | 'key_rotation' | 'feature_flag' | 'configuration'
  | 'revocation_reconnect';
export type SellerOutcome = 'started' | 'succeeded' | 'failed' | 'rejected' | 'contended' | 'interrupted' | 'resumed';
export type SellerFailureCategory =
  | 'none' | 'feature_disabled' | 'invalid_request' | 'unauthorized' | 'invalid_state'
  | 'state_expired' | 'state_replayed' | 'authorization_denied' | 'missing_scope'
  | 'configuration' | 'crypto' | 'lease_busy' | 'fencing_lost' | 'remote_temporary'
  | 'remote_permanent' | 'persistence' | 'revoked' | 'internal';

export type SellerObservation = {
  operation: SellerOperation;
  outcome: SellerOutcome;
  category?: SellerFailureCategory;
  durationMs?: number;
  count?: number;
};

export type SellerLogRecord = {
  event: 'seller.operation';
  operation: SellerOperation;
  outcome: SellerOutcome;
  category: SellerFailureCategory;
  correlation_id: string;
  duration_ms: number;
  count?: number;
};

export type SellerMetrics = {
  increment(operation: SellerOperation, outcome: SellerOutcome, category: SellerFailureCategory, count?: number): void;
};

/** Process-local only. It is intentionally not described as a remote metrics backend. */
export function createSellerLocalMetrics(): SellerMetrics & { snapshot(): Record<string, number> } {
  const counters = new Map<string, number>();
  return {
    increment(operation, outcome, category, count = 1) {
      const key = `${operation}:${outcome}:${category}`;
      counters.set(key, (counters.get(key) ?? 0) + count);
    },
    snapshot() { return Object.fromEntries(counters); },
  };
}

const processLocalMetrics = createSellerLocalMetrics();

function validCorrelationId(value: string | null): value is string {
  return value !== null && /^[a-f0-9]{32}$/i.test(value);
}

/** Accepts only a server-compatible opaque trace id; otherwise generates one. */
export function sellerCorrelationId(request?: Request): string {
  const supplied = request?.headers.get('x-correlation-id') ?? null;
  return validCorrelationId(supplied) ? supplied.toLowerCase() : crypto.randomUUID().replaceAll('-', '');
}

/** Never returns raw provider/database messages, codes, tokens, URLs or identifiers. */
export function classifySellerFailure(error: unknown): SellerFailureCategory {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : '';
  const name = error instanceof Error ? error.name : '';
  if (name === 'SellerCredentialError') return 'crypto';
  if (code === 'feature_unavailable') return 'feature_disabled';
  if (code === 'invalid_request') return 'invalid_request';
  if (code === 'authorization_denied') return 'authorization_denied';
  if (code === 'insufficient_scope') return 'missing_scope';
  if (code === 'network') return 'remote_temporary';
  if (code === 'cancelled' || code === 'rejected' || code === 'invalid_response') return 'remote_permanent';
  if (code === 'busy') return 'lease_busy';
  if (code === 'reauth_required') return 'revoked';
  if (code === 'failed') return 'internal';
  return 'internal';
}

export type SellerObservability = {
  correlationId: string;
  emit(observation: SellerObservation): void;
};

export function createSellerObservability(input: {
  request?: Request;
  correlationId?: string;
  metrics?: SellerMetrics;
  sink?: (record: SellerLogRecord) => void;
} = {}): SellerObservability {
  const correlationId = input.correlationId && validCorrelationId(input.correlationId)
    ? input.correlationId.toLowerCase()
    : sellerCorrelationId(input.request);
  const metrics = input.metrics ?? processLocalMetrics;
  const sink = input.sink ?? ((record) => console.log(JSON.stringify(record)));
  return {
    correlationId,
    emit({ operation, outcome, category = 'none', durationMs = 0, count }) {
      const record: SellerLogRecord = {
        event: 'seller.operation', operation, outcome, category, correlation_id: correlationId,
        duration_ms: Math.max(0, Math.round(durationMs)),
        ...(count === undefined ? {} : { count: Math.max(0, Math.round(count)) }),
      };
      metrics.increment(operation, outcome, category, count);
      sink(record);
    },
  };
}

export function sellerOperationHeaders(correlationId: string): HeadersInit {
  return { 'x-correlation-id': correlationId };
}
