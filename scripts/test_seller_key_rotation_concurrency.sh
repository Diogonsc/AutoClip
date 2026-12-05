#!/usr/bin/env bash
# Two independent local PostgreSQL sessions prove that a Seller key-rotation
# lease cannot be claimed twice. No cloud service, TikTok API or real token is used.
set -euo pipefail

DB_URL="${AUTOCLIP_LOCAL_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
USER_ID="92000000-0000-0000-0000-000000000001"
CONNECTION_ID="92000000-0000-0000-0000-000000000002"
WORKER_A="92000000-0000-0000-0000-000000000003"
WORKER_B="92000000-0000-0000-0000-000000000004"
LOG_A="/tmp/autoclip-seller-key-rotation-a.log"

psql_local() { psql "$DB_URL" -X -v ON_ERROR_STOP=1 "$@"; }
cleanup() {
  psql_local -q -c "delete from public.workspaces where owner_user_id='$USER_ID'::uuid; delete from auth.users where id='$USER_ID'::uuid;" >/dev/null 2>&1 || true
  rm -f "$LOG_A"
}
trap cleanup EXIT
cleanup

psql_local -q -c "insert into auth.users (id,instance_id,aud,role,email) values ('$USER_ID','00000000-0000-0000-0000-000000000000','authenticated','authenticated','seller-key-rotation@test.invalid');"
psql_local -q -c "
  insert into public.seller_connections(id,workspace_id,seller_open_id,user_type,status)
  select '$CONNECTION_ID',id,'rotation-concurrency',0,'CONNECTED' from public.workspaces where owner_user_id='$USER_ID'::uuid;
  insert into public.seller_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,access_expires_at,refresh_expires_at,encryption_key_version)
  values ('$CONNECTION_ID','v1:synthetic:access','v1:synthetic:refresh',now()+interval '1 day',now()+interval '2 days',1);"

(psql_local -Atq -c "
  begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true);
  select count(*) from public.claim_seller_credential_key_rotation('key-2026','$WORKER_A',1);
  select pg_sleep(1); commit;" >"$LOG_A" 2>&1) &
PID_A=$!
sleep 0.2
CLAIM_B="$(psql_local -Atqc "begin; set local role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',true); select count(*) from public.claim_seller_credential_key_rotation('key-2026','$WORKER_B',1); commit;" | tail -n 1 | tr -d '[:space:]')"
wait "$PID_A"
CLAIM_A="$(grep -E '^[0-9]+$' "$LOG_A" | tail -n 1 | tr -d '[:space:]')"

test "$CLAIM_A" = "1"
test "$CLAIM_B" = "0"
test "$(psql_local -Atqc "select rotation_fencing_token from public.seller_credentials where connection_id='$CONNECTION_ID'::uuid")" = "1"
printf 'Seller key rotation concurrency passed: one worker claimed the row; the second SKIP LOCKED worker claimed none.\n'
