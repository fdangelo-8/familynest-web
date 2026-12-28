-- Issue #1096 (richiesta-db of #1087, part A): limit of the requests of «Mandami un link
-- nuovo», counted per IP of the client.
--
-- - private.link_request_key_hash(): the keyed fingerprint of an IP (HMAC-SHA256 with the
--   key of private.link_request_hmac_key).
-- - public.consume_link_request_slot(): called by the server (administrative key) before it
--   asks Supabase Auth for a mail. Under the limit it records the request and returns true
--   («ammessa»); over the limit it records nothing and returns false («oltre il limite»).
-- - private.purge_link_request_attempts(): run by the pg_cron job, deletes the rows older
--   than 10 minutes.
--
-- The limit (#1087), per key, is the pair of constants at the top of
-- consume_link_request_slot() and nowhere else: at most 5 requests in the last 10 minutes.
-- The window is sliding: a request counts while it is younger than 10 minutes (created_at
-- after now() minus 10 minutes). A request over the limit is not recorded, so it does not
-- make the wait longer.
--
-- The key of the count:
-- - null, empty (spaces only), longer than 64 characters or not a single address (not an
--   IP, or an IP with a netmask) → one common key «unknown» (the most protective choice of
--   #1087);
-- - IPv4 → the address; an IPv4 written as IPv6 (::ffff:a.b.c.d) → the same IPv4;
-- - IPv6 → its /64 network: a single connection gets a whole /64 and could otherwise draw
--   a new address for every request.
--
-- Concurrency (lesson: a limit checked with a count before the insert): the requests of one
-- key are serialised by a transaction advisory lock taken before counting, so two requests
-- close together cannot go over the limit.
--
-- Errors of consume_link_request_slot() (the server then sends no mail and answers 500):
-- - P0001 'use POST': called through the Data API with a method other than POST;
-- - 55000: the key of the fingerprint is missing;
-- - class 23 (should a constraint ever fail): raised again without detail (#706).
-- The IP and its fingerprint never appear in an error, a notice or a result.

-- ---------------------------------------------------------------------------
-- The fingerprint of the IP of a client: HMAC-SHA256(key, subject), where subject is
-- 'ip4:<address>', 'ip6:<network /64>' or 'unknown' (see above). Security invoker: it runs as
-- its caller, consume_link_request_slot() (owner postgres); no API role can execute it
-- (grants migration). Raises 55000 without the key.
-- ---------------------------------------------------------------------------
create or replace function private.link_request_key_hash(p_client_ip text)
returns bytea
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ip text := btrim(p_client_ip);
  v_inet inet;
  v_subject text := 'unknown';
  v_key bytea;
begin
  if v_ip is not null and v_ip <> '' and length(p_client_ip) <= 64 then
    begin
      v_inet := v_ip::inet;
    exception
      when invalid_text_representation then
        v_inet := null;
    end;

    if v_inet is not null then
      -- An IPv4 written as IPv6 counts as that IPv4.
      if family(v_inet) = 6 and masklen(v_inet) = 128 and v_inet << '::ffff:0.0.0.0/96'::inet then
        v_inet := '0.0.0.0'::inet + (v_inet - '::ffff:0.0.0.0'::inet);
      end if;

      if family(v_inet) = 4 and masklen(v_inet) = 32 then
        v_subject := 'ip4:' || host(v_inet);
      elsif family(v_inet) = 6 and masklen(v_inet) = 128 then
        v_subject := 'ip6:' || host(network(set_masklen(v_inet, 64)));
      end if;
    end if;
  end if;

  select k.key into v_key from private.link_request_hmac_key k where k.id;
  if v_key is null then
    raise exception 'the key of the link request limit is missing' using errcode = '55000';
  end if;

  return extensions.hmac(convert_to(v_subject, 'UTF8'), v_key, 'sha256');
end;
$$;

revoke execute on function private.link_request_key_hash(text)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- One more request of a new link from the IP p_client_ip, if the limit allows it.
-- true = «ammessa» (recorded), false = «oltre il limite» (nothing recorded).
-- Security definer (owner: postgres, `set search_path = ''`): the API roles have no
-- privilege on the private tables. Executable only by service_role (grants migration): the
-- server calls it with the administrative key, before any sign-in.
-- ---------------------------------------------------------------------------
create or replace function public.consume_link_request_slot(p_client_ip text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- The limit of #1087, per key.
  c_window constant interval := interval '10 minutes';
  c_max constant integer := 5;

  v_key_hash bytea;
  v_count integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_key_hash := private.link_request_key_hash(p_client_ip);

  perform pg_advisory_xact_lock(
    hashtextextended('private.link_request_attempts:' || encode(v_key_hash, 'hex'), 0)
  );

  -- The rows of this key that no longer count.
  delete from private.link_request_attempts a
  where a.key_hash = v_key_hash
    and a.created_at <= now() - c_window;

  select count(*)::integer
  into v_count
  from private.link_request_attempts a
  where a.key_hash = v_key_hash
    and a.created_at > now() - c_window;

  if v_count >= c_max then
    return false;
  end if;

  insert into private.link_request_attempts (key_hash)
  values (v_key_hash);

  return true;
exception
  -- #706: no detail (it would carry the fingerprint) on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The default privileges of the public schema would let every API role execute it until
-- the grants migration: revoked at once.
revoke execute on function public.consume_link_request_slot(text)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Deletes the requests older than 10 minutes at p_now (the window of the limit), of every
-- key. Security invoker: it runs as the role that calls it, postgres for pg_cron (owner of
-- the table). No API role can execute it (grants migration). Returns how many rows it
-- deleted.
-- ---------------------------------------------------------------------------
create or replace function private.purge_link_request_attempts(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_now is null then
    raise exception 'the reference time is required' using errcode = '22004';
  end if;

  delete from private.link_request_attempts a
  where a.created_at <= p_now - interval '10 minutes';

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function private.purge_link_request_attempts(timestamptz)
  from public, anon, authenticated, service_role;
