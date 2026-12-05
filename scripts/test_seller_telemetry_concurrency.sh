#!/usr/bin/env bash
set -euo pipefail

# Local-only two-session proof that the service-role telemetry RPC is
# idempotent under a timeout/retry race. It never prints the local DB URL.
env_output="$(supabase status -o env 2>/dev/null)"
db_url="$(printf '%s\n' "$env_output" | sed -n 's/^DB_URL=//p' | head -n 1)"
db_url="${db_url#\"}"
db_url="${db_url%\"}"
case "$db_url" in postgresql://*@127.0.0.1:*/*|postgresql://*@localhost:*/*) ;; *) echo 'Refusing non-loopback database'; exit 2;; esac

event_id='34000000-0000-4000-8000-000000000001'
sql="begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select public.record_seller_telemetry_event('$event_id','cccccccccccccccccccccccccccccccc','credential_refresh','failed','remote_temporary',1,1); select pg_sleep(1); commit;"
first_log="$(mktemp)"; second_log="$(mktemp)"
trap 'rm -f "$first_log" "$second_log"' EXIT
psql "$db_url" -v ON_ERROR_STOP=1 -qtAX -c "$sql" >"$first_log" & first_pid=$!
sleep 0.1
psql "$db_url" -v ON_ERROR_STOP=1 -qtAX -c "$sql" >"$second_log" & second_pid=$!
wait "$first_pid"; wait "$second_pid"

values="$(cat "$first_log" "$second_log" | grep -E '^(t|f)$' | sort | tr '\n' ',')"
count="$(psql "$db_url" -v ON_ERROR_STOP=1 -qtAX -c "set local role service_role; select count(*) from public.seller_telemetry_events where event_id='$event_id';" | grep -E '^[0-9]+$' | tail -n 1)"
psql "$db_url" -v ON_ERROR_STOP=1 -q -c "begin; set local role service_role; delete from public.seller_telemetry_events where event_id='$event_id'; commit;"
if [[ "$values" != *t* || "$values" != *f* || "$count" != '1' ]]; then
  echo "Seller telemetry concurrency failed (results=$values rows=$count)"; exit 1
fi
echo 'Seller telemetry concurrency passed: concurrent retries produced one persisted event.'
