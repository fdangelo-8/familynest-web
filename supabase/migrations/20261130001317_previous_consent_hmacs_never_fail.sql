-- private.previous_consent_subject_hmacs() never fails (suggestion 2 of the review of #663,
-- and the optional point of the review of #668).
--
-- Same function as 20261127212735 (#662): same signature, result and rule (every previous
-- key of the Vault named consent_evidence_hmac_key_previous_YYYYMMDD, not empty, newest
-- name first; empty without an address, without the Vault or without a previous key).
-- New:
-- - each previous key is read on its own, in its own sub-block: a key that cannot be read
--   is skipped with a warning, and the other previous keys are still used;
-- - when the list of the previous keys itself cannot be read (the Vault fails), it returns
--   the pseudonyms found so far (usually none) with a warning.
-- The warnings carry the SQLSTATE only (never a name, a key or an address). So
-- private.find_consent_evidence(), the lookup done by hand by the administrator of the
-- database, still works with the active key and with every previous key that can be read.
-- The active key stays required: without it the lookup still refuses (22023), because it
-- would miss every proof saved since the last rotation. Only for the lookup, never for the
-- writing. Owner only (privileges set again in the couple_lock_order_grants migration).
create or replace function private.previous_consent_subject_hmacs(p_email text)
returns bytea[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_hmacs bytea[] := '{}'::bytea[];
  v_secret_id uuid;
  v_hmac bytea;
begin
  if to_regclass('vault.decrypted_secrets') is null then
    return v_hmacs;
  end if;

  begin
    for v_secret_id in execute
      'select s.id from vault.decrypted_secrets s where s.name ~ $1 order by s.name desc, s.id'
      using '^consent_evidence_hmac_key_previous_[0-9]{8}$'
    loop
      begin
        execute 'select private.consent_hmac($1, s.decrypted_secret) from vault.decrypted_secrets s where s.id = $2'
          into v_hmac
          using p_email, v_secret_id;

        if v_hmac is not null then
          v_hmacs := v_hmacs || v_hmac;
        end if;
      exception
        when others then
          raise warning 'one previous consent key not read, skipped (SQLSTATE %)', sqlstate;
      end;
    end loop;
  exception
    when others then
      raise warning 'previous consent keys not listed, lookup with the keys read so far (SQLSTATE %)', sqlstate;
  end;

  return v_hmacs;
end;
$$;
