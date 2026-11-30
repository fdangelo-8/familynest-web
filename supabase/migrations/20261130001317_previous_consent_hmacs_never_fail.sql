-- private.previous_consent_subject_hmacs() never fails (suggestion 2 of the review of #663).
--
-- Same function as 20261127212735 (#662): same signature, result and rule (every previous
-- key of the Vault named consent_evidence_hmac_key_previous_YYYYMMDD, not empty, newest
-- name first; empty without an address, without the Vault or without a previous key). New:
-- on any error while reading the previous keys (the Vault, a key that cannot be read) it
-- returns an empty array and leaves a warning with the SQLSTATE only (never a name, a key
-- or an address). So private.find_consent_evidence(), the lookup done by hand by the
-- administrator of the database, still works with the active key alone. The active key
-- stays required: without it the lookup still refuses (22023), because it would miss every
-- proof saved since the last rotation. Only for the lookup, never for the writing. Owner
-- only (privileges set again in the couple_lock_order_grants migration).
create or replace function private.previous_consent_subject_hmacs(p_email text)
returns bytea[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_hmacs bytea[];
begin
  if to_regclass('vault.decrypted_secrets') is null then
    return '{}'::bytea[];
  end if;

  execute 'select coalesce(array_agg(x.h order by x.name desc), ''{}''::bytea[])
           from (
             select s.name, private.consent_hmac($1, s.decrypted_secret) as h
             from vault.decrypted_secrets s
             where s.name ~ $2
           ) x
           where x.h is not null'
    into v_hmacs
    using p_email, '^consent_evidence_hmac_key_previous_[0-9]{8}$';

  return v_hmacs;
exception
  when others then
    raise warning 'previous consent keys not read, lookup with the active key only (SQLSTATE %)', sqlstate;
    return '{}'::bytea[];
end;
$$;
