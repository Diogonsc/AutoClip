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
  stage?: SellerDiagnosticStage;
  httpStatus?: number;
};

export type SellerDiagnosticStage = 'callback_received' | 'state_claimed' | 'state_rejected' | 'exchange_started' | 'exchange_response' | 'exchange_transport_failed' | 'exchange_validated' | 'exchange_rejected' | 'user_type_validated' | 'user_type_rejected' | 'scopes_validated' | 'scopes_rejected' | 'persistence_started' | 'persistence_completed' | 'persistence_rejected' | 'authorization_completed' | 'authorization_interrupted';

export type SellerLogRecord = {
  event: 'seller.operation';
  operation: SellerOperation;
  outcome: SellerOutcome;
  category: SellerFailureCategory;
  correlation_id: string;
  duration_ms: number;
  count?: number;
  stage?: SellerDiagnosticStage;
  http_status?: number;
  timestamp_utc?: string;
};

export type SellerMetrics = {
  increment(operation: SellerOperation, outcome: SellerOutcome, category: SellerFailureCategory, count?: number): void;
};

/** The narrow RPC port keeps durable telemetry independent of Supabase clients. */
export type SellerTelemetryRpcClient = {
  rpc<T>(name: string, args: Record<string, unknown>): Promise<{ data: T | null; error: unknown | null }>;
};

export type SellerPersistentTelemetrySink = {
  persist(record: SellerLogRecord, eventId: string): Promise<'written' | 'duplicate' | 'disabled' | 'failed'>;
};

const stages = new Set<SellerDiagnosticStage>(['callback_received', 'state_claimed', 'state_rejected', 'exchange_started', 'exchange_response', 'exchange_transport_failed', 'exchange_validated', 'exchange_rejected', 'user_type_validated', 'user_type_rejected', 'scopes_validated', 'scopes_rejected', 'persistence_started', 'persistence_completed', 'persistence_rejected', 'authorization_completed', 'authorization_interrupted']);
const persistentStages = new Set<SellerDiagnosticStage>(['exchange_validated', 'exchange_rejected', 'persistence_completed', 'persistence_rejected']);
const allowedRecordKeys = new Set(['event', 'operation', 'outcome', 'category', 'correlation_id', 'duration_ms', 'count', 'stage', 'http_status', 'timestamp_utc']);

const operations = new Set<SellerOperation>([
  'oauth_start', 'oauth_callback', 'oauth_exchange', 'credential_persist',
  'credential_refresh', 'key_rotation', 'feature_flag', 'configuration', 'revocation_reconnect',
]);
const outcomes = new Set<SellerOutcome>(['started', 'succeeded', 'failed', 'rejected', 'contended', 'interrupted', 'resumed']);
const categories = new Set<SellerFailureCategory>([
  'none', 'feature_disabled', 'invalid_request', 'unauthorized', 'invalid_state', 'state_expired',
  'state_replayed', 'authorization_denied', 'missing_scope', 'configuration', 'crypto', 'lease_busy',
  'fencing_lost', 'remote_temporary', 'remote_permanent', 'persistence', 'revoked', 'internal',
]);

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

function validEventId(value: string): boolean {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
}

/** Defensive runtime allowlist for an adapter that can receive untyped input. */
export function isSafeSellerTelemetryRecord(value: unknown): value is SellerLogRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<SellerLogRecord>;
  return Object.keys(value).every((key) => allowedRecordKeys.has(key))
    && record.event === 'seller.operation'
    && typeof record.operation === 'string' && operations.has(record.operation as SellerOperation)
    && typeof record.outcome === 'string' && outcomes.has(record.outcome as SellerOutcome)
    && typeof record.category === 'string' && categories.has(record.category as SellerFailureCategory)
    && typeof record.correlation_id === 'string' && validCorrelationId(record.correlation_id)
    && typeof record.duration_ms === 'number' && Number.isSafeInteger(record.duration_ms) && record.duration_ms >= 0 && record.duration_ms <= 2147483647
    && (record.count === undefined || (typeof record.count === 'number' && Number.isSafeInteger(record.count) && record.count >= 0 && record.count <= 2147483647))
    && (record.stage === undefined || stages.has(record.stage))
    && (record.http_status === undefined || (Number.isInteger(record.http_status) && record.http_status >= 100 && record.http_status <= 599))
    && (record.timestamp_utc === undefined || (typeof record.timestamp_utc === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(record.timestamp_utc) && !Number.isNaN(Date.parse(record.timestamp_utc))));
}

/**
 * Bounded, idempotent, best-effort RPC sink. The caller deliberately does not
 * await it: operational telemetry must never decide an OAuth/token outcome.
 * A timeout can still complete server-side; event_id makes the retry harmless.
 */
export function createSellerPersistentTelemetrySink(input: {
  enabled: boolean;
  client: SellerTelemetryRpcClient;
  timeoutMs?: number;
  maxAttempts?: number;
}): SellerPersistentTelemetrySink {
  const timeoutMs = input.timeoutMs ?? 250;
  const maxAttempts = input.maxAttempts ?? 2;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5_000) throw new Error('invalid telemetry timeout');
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 2) throw new Error('invalid telemetry retry limit');
  return {
    async persist(record, eventId) {
      if (!input.enabled) return 'disabled';
      if (!isSafeSellerTelemetryRecord(record) || !validEventId(eventId)) return 'failed';
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const result = await Promise.race([
            input.client.rpc<boolean>('record_seller_telemetry_event', {
              p_event_id: eventId, p_correlation_id: record.correlation_id,
              p_operation: record.operation, p_outcome: record.outcome, p_category: record.category,
              p_duration_ms: record.duration_ms, p_count: record.count ?? null,
            }),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error('telemetry timeout')), timeoutMs)),
          ]);
          if (!result.error && typeof result.data === 'boolean') return result.data ? 'written' : 'duplicate';
        } catch {
          // A bounded retry below is intentional; errors are never logged here.
        }
      }
      return 'failed';
    },
  };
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
  persistentSink?: SellerPersistentTelemetrySink;
} = {}): SellerObservability {
  const correlationId = input.correlationId && validCorrelationId(input.correlationId)
    ? input.correlationId.toLowerCase()
    : sellerCorrelationId(input.request);
  const metrics = input.metrics ?? processLocalMetrics;
  const sink = input.sink ?? ((record) => console.log(JSON.stringify(record)));
  return {
    correlationId,
    emit({ operation, outcome, category = 'none', durationMs = 0, count, stage, httpStatus }) {
      const record: SellerLogRecord = {
        event: 'seller.operation', operation, outcome, category, correlation_id: correlationId,
        duration_ms: Math.max(0, Math.round(durationMs)),
        ...(count === undefined ? {} : { count: Math.max(0, Math.round(count)) }),
        ...(stage === undefined ? {} : { stage }),
        ...(httpStatus === undefined ? {} : { http_status: httpStatus }),
        timestamp_utc: new Date().toISOString(),
      };
      if (!isSafeSellerTelemetryRecord(record)) return;
      const persistLegacyEvent = stage === undefined || persistentStages.has(stage);
      if (persistLegacyEvent) {
        try { metrics.increment(operation, outcome, category, count); } catch { /* diagnostics are best-effort */ }
      }
      try { sink(record); } catch { /* diagnostics must never alter OAuth */ }
      // Persistence is detached and sanitized. A telemetry outage must not
      // delay or alter OAuth, refresh, or key-rotation state changes.
      try { if (persistLegacyEvent) void input.persistentSink?.persist(record, crypto.randomUUID()).catch(() => undefined); } catch { /* best-effort even for a synchronous sink failure */ }
    },
  };
}

export function sellerOperationHeaders(correlationId: string): HeadersInit {
  return { 'x-correlation-id': correlationId };
}
