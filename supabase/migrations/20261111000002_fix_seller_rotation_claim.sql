-- Forward-only correction for the local keyring migration: qualify the column
-- name that collides with the RETURNS TABLE output variable in PL/pgSQL.
create or replace function public.claim_seller_credential_key_rotation(p_active_key_id text,p_worker uuid,p_limit integer default 25)
returns table(connection_id uuid,workspace_id uuid,credential_version bigint,rotation_fencing_token bigint,encryption_key_id text,access_token_ciphertext text,refresh_token_ciphertext text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_active_key_id !~ '^[a-z][a-z0-9_-]{1,63}$' or p_worker is null or p_limit<1 or p_limit>100 then raise exception 'invalid key rotation request' using errcode='22023'; end if;
 return query with candidates as (
   select c.connection_id from public.seller_credentials c join public.seller_connections s on s.id=c.connection_id
   where s.status='CONNECTED' and coalesce(c.encryption_key_id,'legacy-v1')<>p_active_key_id
     and (c.refresh_lease_expires_at is null or c.refresh_lease_expires_at<=clock_timestamp())
     and (c.rotation_lease_expires_at is null or c.rotation_lease_expires_at<=clock_timestamp())
   order by c.connection_id for update of c skip locked limit p_limit
 ), claimed as (
   update public.seller_credentials c set rotation_lease_owner=p_worker,rotation_lease_expires_at=clock_timestamp()+interval '90 seconds',rotation_fencing_token=c.rotation_fencing_token+1,updated_at=now()
   from candidates x where c.connection_id=x.connection_id
   returning c.connection_id,c.credential_version,c.rotation_fencing_token,c.encryption_key_id,c.access_token_ciphertext,c.refresh_token_ciphertext
 ) select q.connection_id,s.workspace_id,q.credential_version,q.rotation_fencing_token,q.encryption_key_id,q.access_token_ciphertext,q.refresh_token_ciphertext from claimed q join public.seller_connections s on s.id=q.connection_id;
end $$;

-- Keyring-aware refresh keeps the key identifier and ciphertext in one fenced
-- write. The original refresh RPC remains for legacy callers during rollout.
create or replace function public.read_seller_refresh_credential(p_connection uuid,p_worker uuid,p_fencing bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.seller_credentials%rowtype; v_workspace uuid; v_open_id text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 select c.workspace_id,c.seller_open_id into v_workspace,v_open_id from public.seller_connections c where c.id=p_connection for update;
 select * into v from public.seller_credentials where connection_id=p_connection and refresh_lease_owner=p_worker and refresh_fencing_token=p_fencing and refresh_lease_expires_at>clock_timestamp() for update;
 if not found then raise exception 'refresh lease lost' using errcode='42501'; end if;
 return jsonb_build_object('workspace_id',v_workspace,'seller_open_id',v_open_id,'refresh_ciphertext',v.refresh_token_ciphertext,'encryption_key_version',v.encryption_key_version,'encryption_key_id',v.encryption_key_id,'credential_version',v.credential_version);
end $$;

create function public.complete_seller_credential_refresh_v2(p_connection uuid,p_worker uuid,p_fencing bigint,p_version bigint,p_key_id text,p_enc_access text,p_enc_refresh text,p_access_exp timestamptz,p_refresh_exp timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_workspace uuid; v_rows integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_key_id is not null and p_key_id !~ '^[a-z][a-z0-9_-]{1,63}$' then raise exception 'invalid key id' using errcode='22023'; end if;
 if coalesce(p_enc_access,'')='' or coalesce(p_enc_refresh,'')='' or p_access_exp<=clock_timestamp() or p_refresh_exp<p_access_exp then raise exception 'invalid refresh payload' using errcode='22023'; end if;
 update public.seller_credentials set access_token_ciphertext=p_enc_access,refresh_token_ciphertext=p_enc_refresh,encryption_key_id=p_key_id,access_expires_at=p_access_exp,refresh_expires_at=p_refresh_exp,credential_version=credential_version+1,refresh_lease_owner=null,refresh_lease_expires_at=null,updated_at=now()
 where connection_id=p_connection and credential_version=p_version and refresh_fencing_token=p_fencing and refresh_lease_owner=p_worker and refresh_lease_expires_at>clock_timestamp() and (rotation_lease_expires_at is null or rotation_lease_expires_at<=clock_timestamp());
 get diagnostics v_rows=row_count; if v_rows<>1 then return false; end if;
 select workspace_id into v_workspace from public.seller_connections where id=p_connection;
 insert into public.seller_audit_events(workspace_id,connection_id,event_type) values(v_workspace,p_connection,'REFRESH_COMPLETED'); return true;
end $$;

revoke execute on function public.complete_seller_credential_refresh_v2(uuid,uuid,bigint,bigint,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.complete_seller_credential_refresh_v2(uuid,uuid,bigint,bigint,text,text,text,timestamptz,timestamptz) to service_role;
