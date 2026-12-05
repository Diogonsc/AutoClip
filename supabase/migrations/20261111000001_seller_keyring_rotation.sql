-- Local-only keyring preparation. Keep old key material available until every
-- legacy/v2 credential has been verified and the transition is approved.
alter table public.seller_credentials
  add column encryption_key_id text,
  add column rotation_lease_owner uuid,
  add column rotation_lease_expires_at timestamptz,
  add column rotation_fencing_token bigint not null default 0,
  add constraint seller_credentials_key_id_check check (
    encryption_key_id is null or encryption_key_id ~ '^[a-z][a-z0-9_-]{1,63}$'
  );

alter table public.seller_audit_events drop constraint seller_audit_events_event_type_check;
alter table public.seller_audit_events add constraint seller_audit_events_event_type_check check (
  event_type in ('OAUTH_STARTED','STATE_CLAIMED','OAUTH_COMPLETED','OAUTH_FAILED','REFRESH_STARTED','REFRESH_COMPLETED','REFRESH_FAILED','REAUTH_REQUIRED','CONNECTION_REVOKED','KEY_ROTATION_STARTED','KEY_ROTATION_COMPLETED','KEY_ROTATION_FAILED')
);

create index seller_credentials_key_rotation_idx on public.seller_credentials(encryption_key_id, connection_id);

-- New completion contract persists key id separately from credential_version.
create function public.complete_seller_oauth_authorization_v2(
  p_state uuid,p_connection uuid,p_open_id text,p_name text,p_region text,p_scopes text[],
  p_enc_access text,p_enc_refresh text,p_access_exp timestamptz,p_refresh_exp timestamptz,
  p_key_version smallint,p_key_id text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_state public.seller_oauth_states; v_existing uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_key_id !~ '^[a-z][a-z0-9_-]{1,63}$' or coalesce(btrim(p_open_id),'')='' or coalesce(btrim(p_enc_access),'')='' or coalesce(btrim(p_enc_refresh),'')='' or p_access_exp is null or p_refresh_exp is null or p_refresh_exp<p_access_exp or p_key_version<1 then raise exception 'invalid seller authorization payload' using errcode='22023'; end if;
 select * into v_state from public.seller_oauth_states where id=p_state and status='CLAIMED' for update;
 if not found then raise exception 'state not claimed' using errcode='42501'; end if;
 if v_state.connection_id is not null and v_state.connection_id<>p_connection then raise exception 'state/connection mismatch' using errcode='42501'; end if;
 select id into v_existing from public.seller_connections where workspace_id=v_state.workspace_id and seller_open_id=p_open_id for update;
 if found and v_existing<>p_connection then raise exception 'seller already connected; reconnect using its connection id' using errcode='23505'; end if;
 if found then update public.seller_connections set seller_name=nullif(btrim(p_name),''),seller_region=nullif(btrim(p_region),''),granted_scopes=coalesce(p_scopes,'{}'),status='CONNECTED',updated_at=now() where id=p_connection;
 else insert into public.seller_connections(id,workspace_id,seller_open_id,seller_name,seller_region,user_type,granted_scopes) values(p_connection,v_state.workspace_id,p_open_id,nullif(btrim(p_name),''),nullif(btrim(p_region),''),0,coalesce(p_scopes,'{}')); end if;
 insert into public.seller_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,access_expires_at,refresh_expires_at,encryption_key_version,encryption_key_id) values(p_connection,p_enc_access,p_enc_refresh,p_access_exp,p_refresh_exp,p_key_version,p_key_id)
 on conflict(connection_id) do update set access_token_ciphertext=excluded.access_token_ciphertext,refresh_token_ciphertext=excluded.refresh_token_ciphertext,access_expires_at=excluded.access_expires_at,refresh_expires_at=excluded.refresh_expires_at,encryption_key_version=excluded.encryption_key_version,encryption_key_id=excluded.encryption_key_id,credential_version=public.seller_credentials.credential_version+1,refresh_lease_owner=null,refresh_lease_expires_at=null,rotation_lease_owner=null,rotation_lease_expires_at=null,updated_at=now();
 update public.seller_oauth_states set status='COMPLETED',completed_at=now(),connection_id=p_connection where id=v_state.id;
 insert into public.seller_audit_events(workspace_id,connection_id,event_type,metadata) values(v_state.workspace_id,p_connection,'OAUTH_COMPLETED',jsonb_build_object('key_id',p_key_id));
 return p_connection;
end $$;
revoke execute on function public.complete_seller_oauth_authorization_v2(uuid,uuid,text,text,text,text[],text,text,timestamptz,timestamptz,smallint,text) from public,anon,authenticated;
grant execute on function public.complete_seller_oauth_authorization_v2(uuid,uuid,text,text,text,text[],text,text,timestamptz,timestamptz,smallint,text) to service_role;

-- A refresh cannot begin while a rotation owns a row. It uses its existing
-- fence/version CAS and therefore cannot restore a stale refresh token.
create or replace function public.acquire_seller_credential_refresh(p_connection uuid,p_worker uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.seller_credentials; v_workspace uuid; v_open_id text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_connection is null or p_worker is null then raise exception 'invalid refresh lease' using errcode='22023'; end if;
 select c.workspace_id,c.seller_open_id into v_workspace,v_open_id from public.seller_connections c where c.id=p_connection and c.status='CONNECTED' for update;
 select * into v from public.seller_credentials where connection_id=p_connection for update;
 if not found then return jsonb_build_object('state','REAUTH_REQUIRED'); end if;
 if v.rotation_lease_expires_at is not null and v.rotation_lease_expires_at>clock_timestamp() then return jsonb_build_object('state','BUSY'); end if;
 if v.refresh_lease_expires_at is not null and v.refresh_lease_expires_at>clock_timestamp() then return jsonb_build_object('state','BUSY'); end if;
 if v.refresh_expires_at<=clock_timestamp() then update public.seller_connections set status='REAUTH_REQUIRED',updated_at=now() where id=p_connection; return jsonb_build_object('state','REAUTH_REQUIRED'); end if;
 update public.seller_credentials set refresh_lease_owner=p_worker,refresh_lease_expires_at=clock_timestamp()+interval '90 seconds',refresh_fencing_token=refresh_fencing_token+1,updated_at=now() where connection_id=p_connection returning * into v;
 return jsonb_build_object('state','ACQUIRED','workspace_id',v_workspace,'seller_open_id',v_open_id,'credential_version',v.credential_version,'fencing_token',v.refresh_fencing_token);
end $$;

create function public.claim_seller_credential_key_rotation(p_active_key_id text,p_worker uuid,p_limit integer default 25)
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

create function public.complete_seller_credential_key_rotation(p_connection uuid,p_worker uuid,p_fencing bigint,p_version bigint,p_key_id text,p_enc_access text,p_enc_refresh text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_workspace uuid; v_rows integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_key_id !~ '^[a-z][a-z0-9_-]{1,63}$' or coalesce(p_enc_access,'')='' or coalesce(p_enc_refresh,'')='' then raise exception 'invalid key rotation payload' using errcode='22023'; end if;
 update public.seller_credentials set access_token_ciphertext=p_enc_access,refresh_token_ciphertext=p_enc_refresh,encryption_key_id=p_key_id,credential_version=credential_version+1,rotation_lease_owner=null,rotation_lease_expires_at=null,updated_at=now() where connection_id=p_connection and credential_version=p_version and rotation_fencing_token=p_fencing and rotation_lease_owner=p_worker and rotation_lease_expires_at>clock_timestamp() and (refresh_lease_expires_at is null or refresh_lease_expires_at<=clock_timestamp());
 get diagnostics v_rows=row_count; if v_rows<>1 then return false; end if;
 select workspace_id into v_workspace from public.seller_connections where id=p_connection;
 insert into public.seller_audit_events(workspace_id,connection_id,event_type,metadata) values(v_workspace,p_connection,'KEY_ROTATION_COMPLETED',jsonb_build_object('key_id',p_key_id)); return true;
end $$;

create function public.fail_seller_credential_key_rotation(p_connection uuid,p_worker uuid,p_fencing bigint,p_version bigint,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_workspace uuid; v_rows integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'forbidden' using errcode='42501'; end if;
 if p_reason not in ('DECRYPT_FAILED','PERSIST_FAILED') then raise exception 'invalid key rotation reason' using errcode='22023'; end if;
 update public.seller_credentials set rotation_lease_owner=null,rotation_lease_expires_at=null,updated_at=now() where connection_id=p_connection and credential_version=p_version and rotation_fencing_token=p_fencing and rotation_lease_owner=p_worker;
 get diagnostics v_rows=row_count; if v_rows<>1 then return false; end if;
 select workspace_id into v_workspace from public.seller_connections where id=p_connection;
 insert into public.seller_audit_events(workspace_id,connection_id,event_type,metadata) values(v_workspace,p_connection,'KEY_ROTATION_FAILED',jsonb_build_object('reason',p_reason)); return true;
end $$;

revoke execute on function public.claim_seller_credential_key_rotation(text,uuid,integer),public.complete_seller_credential_key_rotation(uuid,uuid,bigint,bigint,text,text,text),public.fail_seller_credential_key_rotation(uuid,uuid,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.claim_seller_credential_key_rotation(text,uuid,integer),public.complete_seller_credential_key_rotation(uuid,uuid,bigint,bigint,text,text,text),public.fail_seller_credential_key_rotation(uuid,uuid,bigint,bigint,text) to service_role;
