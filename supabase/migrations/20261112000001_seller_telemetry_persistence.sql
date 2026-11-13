-- Local-only pre-Sandbox preparation. This is a low-cardinality operational
-- trail, not a credential/audit payload store. Never add free-form metadata.
create table public.seller_telemetry_events (
  event_id uuid primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp() + interval '30 days'),
  correlation_id text not null check (correlation_id ~ '^[a-f0-9]{32}$'),
  operation text not null check (operation in ('oauth_start','oauth_callback','oauth_exchange','credential_persist','credential_refresh','key_rotation','feature_flag','configuration','revocation_reconnect')),
  outcome text not null check (outcome in ('started','succeeded','failed','rejected','contended','interrupted','resumed')),
  category text not null check (category in ('none','feature_disabled','invalid_request','unauthorized','invalid_state','state_expired','state_replayed','authorization_denied','missing_scope','configuration','crypto','lease_busy','fencing_lost','remote_temporary','remote_permanent','persistence','revoked','internal')),
  duration_ms integer not null check (duration_ms >= 0),
  event_count integer check (event_count is null or event_count >= 0),
  check (expires_at > occurred_at and expires_at <= occurred_at + interval '31 days')
);

create index seller_telemetry_events_expires_at_idx on public.seller_telemetry_events(expires_at);
create index seller_telemetry_events_correlation_idx on public.seller_telemetry_events(correlation_id, occurred_at desc);
alter table public.seller_telemetry_events enable row level security;
revoke all on public.seller_telemetry_events from public, anon, authenticated;

-- Only server-side service-role code may write the fixed schema. The function
-- is idempotent by caller-supplied UUID, so a timeout/retry cannot duplicate it.
create function public.record_seller_telemetry_event(
  p_event_id uuid, p_correlation_id text, p_operation text, p_outcome text,
  p_category text, p_duration_ms integer, p_count integer default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_rows integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
  if p_event_id is null or p_correlation_id is null or p_correlation_id !~ '^[a-f0-9]{32}$'
    or p_operation is null or p_operation not in ('oauth_start','oauth_callback','oauth_exchange','credential_persist','credential_refresh','key_rotation','feature_flag','configuration','revocation_reconnect')
    or p_outcome is null or p_outcome not in ('started','succeeded','failed','rejected','contended','interrupted','resumed')
    or p_category is null or p_category not in ('none','feature_disabled','invalid_request','unauthorized','invalid_state','state_expired','state_replayed','authorization_denied','missing_scope','configuration','crypto','lease_busy','fencing_lost','remote_temporary','remote_permanent','persistence','revoked','internal')
    or p_duration_ms is null or p_duration_ms < 0 or (p_count is not null and p_count < 0)
  then raise exception 'invalid seller telemetry event' using errcode='22023'; end if;
  insert into public.seller_telemetry_events(event_id, correlation_id, operation, outcome, category, duration_ms, event_count)
  values(p_event_id, lower(p_correlation_id), p_operation, p_outcome, p_category, p_duration_ms, p_count)
  on conflict (event_id) do nothing;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

-- A scheduled caller may invoke this in bounded pages. It cannot erase events
-- early and no destructive rollback is required to stop the feature.
create function public.purge_expired_seller_telemetry_events(p_limit integer default 1000)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_rows integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
  if p_limit < 1 or p_limit > 10000 then raise exception 'invalid telemetry purge limit' using errcode='22023'; end if;
  delete from public.seller_telemetry_events where event_id in (
    select event_id from public.seller_telemetry_events
    where expires_at <= clock_timestamp() order by expires_at limit p_limit
  );
  get diagnostics v_rows = row_count;
  return v_rows;
end $$;

revoke execute on function public.record_seller_telemetry_event(uuid,text,text,text,text,integer,integer), public.purge_expired_seller_telemetry_events(integer) from public, anon, authenticated;
grant execute on function public.record_seller_telemetry_event(uuid,text,text,text,text,integer,integer), public.purge_expired_seller_telemetry_events(integer) to service_role;
