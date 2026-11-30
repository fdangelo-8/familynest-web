-- One lock order (security recommendations of #663), written in the household_lock_order
-- migration: 1 the account, 2 the member row, 3 its invitation, 4 the lock of the
-- household, 5 the other rows of the household. And private.previous_consent_subject_hmacs()
-- that never fails (review of #663).
--
-- pgTAP runs in one session, so two transactions waiting for each other cannot be shown
-- here: the order is checked in the source of each function (position of each lock), and
-- the behaviour of each function is checked again with a real call (the other test files
-- of these functions cover every error).
-- The keys of the Vault are made-up values valid only inside this test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- ---------------------------------------------------------------------------
-- accept_invitation_with_color: member (2), invitation (3), household (4), couple (5).
-- ---------------------------------------------------------------------------
create function pg_temp.src(p_function regprocedure) returns text
language sql stable as $$ select p.prosrc from pg_proc p where p.oid = p_function $$;

select ok(
  position('where m.id = v_member_id' in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)'))
    between 1
    and position('where i.id = v_invitation_id' in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)')),
  'accept_invitation_with_color locks the member row before the invitation'
);
select ok(
  position('where i.id = v_invitation_id' in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)'))
    between 1
    and position('pg_advisory_xact_lock(hashtextextended(v_invitation.household_id::text, 0))'
                 in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)')),
  'accept_invitation_with_color locks the invitation before the household'
);
select ok(
  position('pg_advisory_xact_lock(hashtextextended(v_invitation.household_id::text, 0))'
           in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)'))
    between 1
    and position('color already taken' in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)'))
  and position('color already taken' in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)'))
    < position('private.household_make_couple_equal(v_invitation.household_id)'
               in pg_temp.src('public.accept_invitation_with_color(text, public.member_color)')),
  'accept_invitation_with_color takes the household before reading the other members and the couple'
);
select ok(
  pg_temp.src('public.accept_invitation_with_color(text, public.member_color)') !~ 'for update of',
  'accept_invitation_with_color no longer locks invitation and member in one statement'
);

-- ---------------------------------------------------------------------------
-- delete_own_account: account (1), member (2, for key share), household (4), deletion.
-- ---------------------------------------------------------------------------
select ok(
  position('from auth.users u' in pg_temp.src('public.delete_own_account(boolean)'))
    between 1
    and position(E'where m.user_id = v_uid\n  for key share;' in pg_temp.src('public.delete_own_account(boolean)')),
  'delete_own_account locks the account before the member row'
);
select ok(
  position(E'where m.user_id = v_uid\n  for key share;' in pg_temp.src('public.delete_own_account(boolean)'))
    between 1
    and position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))'
                 in pg_temp.src('public.delete_own_account(boolean)')),
  'delete_own_account locks the member row (for key share) before the household'
);
select ok(
  pg_temp.src('public.delete_own_account(boolean)') !~ 'from public\.household_members m\s+where m\.user_id = v_uid\s+for (no key )?update',
  'delete_own_account takes no stronger lock than key share on the member row before the household (review of #668)'
);
select ok(
  position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))' in pg_temp.src('public.delete_own_account(boolean)'))
    < position('perform private.delete_account(' in pg_temp.src('public.delete_own_account(boolean)')),
  'delete_own_account deletes after the lock of the household'
);

-- ---------------------------------------------------------------------------
-- request_account_deletion: account (1), member (2, for key share), household (4), the
-- role read again, heir (5).
-- ---------------------------------------------------------------------------
select ok(
  position(E'where u.id = v_uid\n  for key share;' in pg_temp.src('public.request_account_deletion(boolean)'))
    between 1
    and position(E'where m.user_id = v_uid\n  for key share;' in pg_temp.src('public.request_account_deletion(boolean)')),
  'request_account_deletion locks the account before the member row'
);
select ok(
  position(E'where m.user_id = v_uid\n  for key share;' in pg_temp.src('public.request_account_deletion(boolean)'))
    between 1
    and position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))'
                 in pg_temp.src('public.request_account_deletion(boolean)')),
  'request_account_deletion locks the member row (for key share) before the household'
);
select ok(
  pg_temp.src('public.request_account_deletion(boolean)') !~ 'for (no key )?update',
  'request_account_deletion takes no stronger lock than key share (review of #668)'
);
select ok(
  position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))'
           in pg_temp.src('public.request_account_deletion(boolean)'))
    between 1
    and position('select m.is_admin into v_is_admin' in pg_temp.src('public.request_account_deletion(boolean)')),
  'request_account_deletion reads the role again after the lock of the household'
);
select ok(
  position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))'
           in pg_temp.src('public.request_account_deletion(boolean)'))
    < position('private.household_heir(' in pg_temp.src('public.request_account_deletion(boolean)')),
  'request_account_deletion changes the heir after the lock of the household'
);

-- ---------------------------------------------------------------------------
-- invite_adult (#663) and the triggers: the row first, then the household.
-- ---------------------------------------------------------------------------
select ok(
  position('for key share' in pg_temp.src('public.invite_adult(text, public.member_color)'))
    between 1
    and position('pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0))'
                 in pg_temp.src('public.invite_adult(text, public.member_color)')),
  'invite_adult still locks the row of the caller before the household'
);
select results_eq(
  $$ select t.tgname::text collate "default", (t.tgtype & 1) = 1
     from pg_trigger t
     where t.tgrelid = 'public.household_members'::regclass
       and t.tgname in ('household_members_guard_update', 'household_members_couple_guard_delete',
                        'household_members_couple_guard_update', 'household_members_after_delete',
                        'household_members_couple_after_delete')
     order by t.tgname $$,
  $$ values ('household_members_after_delete', true), ('household_members_couple_after_delete', true),
            ('household_members_couple_guard_delete', true), ('household_members_couple_guard_update', true),
            ('household_members_guard_update', true) $$,
  'the triggers that take the household are row triggers: the statement has locked the row before'
);

-- ---------------------------------------------------------------------------
-- Same signatures and privileges.
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in ('public.accept_invitation_with_color(text, public.member_color)'::regprocedure,
                   'public.delete_own_account(boolean)'::regprocedure,
                   'public.request_account_deletion(boolean)'::regprocedure)),
  'the three functions stay security definer with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.accept_invitation_with_color(text, public.member_color)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_own_account(boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.request_account_deletion(boolean)', 'execute')
  and not has_function_privilege('anon', 'public.accept_invitation_with_color(text, public.member_color)', 'execute')
  and not has_function_privilege('anon', 'public.delete_own_account(boolean)', 'execute')
  and not has_function_privilege('anon', 'public.request_account_deletion(boolean)', 'execute'),
  'signed-in users execute them, anon never'
);

-- ---------------------------------------------------------------------------
-- The functions still work (a real call each, in the seed).
-- ---------------------------------------------------------------------------
-- Zara, alone in «Sola» (created here as database owner), deletes her account at once.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '66400000-0000-4000-8000-0000000000a1', 'authenticated',
        'authenticated', 'utente-664-a1@example.com', '{}'::jsonb, now(), now());
insert into public.households (id, name, household_type)
values ('66410000-0000-4000-8000-00000000000a', 'Sola', 'family_with_children');
insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values ('66420000-0000-4000-8000-000000000a01', '66410000-0000-4000-8000-00000000000a', 'adult', 'Zara', 'pomodoro',
        '66400000-0000-4000-8000-0000000000a1', true, now() - interval '9 days', now() - interval '9 days');

-- Paolo (Casa Bianchi, does not organise) asks for the deletion: Giulia stays, nothing to hand over.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  public.request_account_deletion(false),
  (now() at time zone 'Europe/Rome')::date + 14,
  'request_account_deletion still answers the last day to think it over'
);
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(true) $$, 'delete_own_account still deletes the account');
reset role;
select is_empty(
  $$ select 1 from auth.users u where u.id = '66400000-0000-4000-8000-0000000000a1'
     union all
     select 1 from public.households h where h.id = '66410000-0000-4000-8000-00000000000a' $$,
  'the account of Zara is gone, and her household with it'
);

-- ---------------------------------------------------------------------------
-- previous_consent_subject_hmacs(): an error while reading the previous keys never stops
-- the lookup, which goes on with the active key.
-- ---------------------------------------------------------------------------
delete from vault.secrets s where s.name like 'consent_evidence_hmac_key%';
select vault.create_secret('pgtap-only-active-key-664', 'consent_evidence_hmac_key', 'pgTAP only');
select vault.create_secret('pgtap-only-broken-key-664', 'consent_evidence_hmac_key_previous_20261101', 'pgTAP only');

insert into private.consent_evidence (subject_hmac, kind, granted, source, decided_at, account_deleted_on, purge_after)
values (
  extensions.hmac(convert_to('reclamo-664@example.com', 'UTF8'), convert_to('pgtap-only-active-key-664', 'UTF8'), 'sha256'),
  'terms_and_privacy', true, 'signup', now() - interval '1 day', (now() at time zone 'Europe/Rome')::date,
  ((now() at time zone 'Europe/Rome')::date + interval '5 years')::date
);

-- A previous key that cannot be read: the rule of the pseudonym fails for that key only
-- (replaced inside this transaction; the active key works as before).
create or replace function private.consent_hmac(p_email text, p_key text)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_key = 'pgtap-only-broken-key-664' then
    raise exception 'pgTAP: unreadable key' using errcode = 'XX000';
  end if;
  return case
    when lower(regexp_replace(coalesce(p_email, ''), '\s', '', 'g')) = ''
      or coalesce(p_key, '') = '' then null
    else extensions.hmac(
      convert_to(lower(regexp_replace(p_email, '\s', '', 'g')), 'UTF8'),
      convert_to(p_key, 'UTF8'),
      'sha256'
    )
  end;
end;
$$;

select lives_ok(
  $$ select private.previous_consent_subject_hmacs('reclamo-664@example.com') $$,
  'an error on the previous keys does not raise'
);
select is(
  private.previous_consent_subject_hmacs('reclamo-664@example.com'),
  '{}'::bytea[],
  'with only an unreadable previous key it answers no previous pseudonym'
);
select results_eq(
  $$ select f.kind::text from private.find_consent_evidence('reclamo-664@example.com') f $$,
  $$ values ('terms_and_privacy'::text) $$,
  'the lookup by hand still finds the proof of the active key'
);

-- One unreadable key does not hide the others (optional point of the review of #668): two
-- readable previous keys, one newer and one older than the broken one, each with a proof.
select vault.create_secret('pgtap-only-newer-key-664', 'consent_evidence_hmac_key_previous_20261120', 'pgTAP only');
select vault.create_secret('pgtap-only-older-key-664', 'consent_evidence_hmac_key_previous_20261015', 'pgTAP only');
insert into private.consent_evidence (subject_hmac, kind, granted, source, decided_at, account_deleted_on, purge_after)
select extensions.hmac(convert_to('reclamo-664@example.com', 'UTF8'), convert_to(k.key, 'UTF8'), 'sha256'),
       k.kind::public.consent_kind, true, 'signup', now() - k.age, (now() at time zone 'Europe/Rome')::date,
       ((now() at time zone 'Europe/Rome')::date + interval '5 years')::date
from (values
  ('pgtap-only-newer-key-664', 'adult', interval '2 days'),
  ('pgtap-only-older-key-664', 'usage_analytics', interval '3 days')
) as k(key, kind, age);
select is(
  private.previous_consent_subject_hmacs('reclamo-664@example.com'),
  array[
    extensions.hmac(convert_to('reclamo-664@example.com', 'UTF8'), convert_to('pgtap-only-newer-key-664', 'UTF8'), 'sha256'),
    extensions.hmac(convert_to('reclamo-664@example.com', 'UTF8'), convert_to('pgtap-only-older-key-664', 'UTF8'), 'sha256')
  ],
  'the unreadable key is skipped alone: the two other previous keys are still used, newest name first'
);
select results_eq(
  $$ select f.kind::text from private.find_consent_evidence('reclamo-664@example.com') f $$,
  $$ values ('usage_analytics'::text), ('adult'), ('terms_and_privacy') $$,
  'the lookup finds the proofs of the active key and of every readable previous key'
);
delete from vault.secrets s where s.name = 'consent_evidence_hmac_key';
select throws_ok(
  $$ select * from private.find_consent_evidence('reclamo-664@example.com') $$, '22023', null,
  'without the active key the lookup still refuses (22023)'
);
select ok(
  not has_function_privilege('anon', 'private.previous_consent_subject_hmacs(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.previous_consent_subject_hmacs(text)', 'execute')
  and not has_function_privilege('service_role', 'private.previous_consent_subject_hmacs(text)', 'execute')
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
       from pg_proc p where p.oid = 'private.previous_consent_subject_hmacs(text)'::regprocedure),
  'previous_consent_subject_hmacs stays for the database owner only, security invoker'
);

-- ---------------------------------------------------------------------------
-- The index of push_deliveries.notification_id (performance advisors).
-- ---------------------------------------------------------------------------
select ok(
  exists (
    select 1 from pg_index i
    where i.indexrelid = 'private.push_deliveries_notification_id_idx'::regclass
      and i.indrelid = 'private.push_deliveries'::regclass
      and i.indisvalid
      and not i.indisunique
      and pg_get_expr(i.indpred, i.indrelid) = '(notification_id IS NOT NULL)'
  ),
  'push_deliveries has an index on notification_id for the cascade from notifications'
);

select * from finish();
rollback;
