-- Issue #1112 (for #545 §7 points 1 and 5): the read-only rule of the linked calendars in
-- the schema, for every role (the app, the synchronisation service, the database owner).
-- The existing rows were brought to the rule by linked_calendars_read_only_data.
--
-- - external_calendars.direction: default 'incoming' and a check that allows nothing else
--   (CA-1). The enum public.calendar_direction keeps the value 'two_way' (a value of an enum
--   cannot be dropped without rewriting the column): the check refuses it (23514);
-- - external_calendars.is_new_events_target: a check that allows only false (CA-1). The
--   old checks (external_calendars_read_only_incoming, external_calendars_target_eligible)
--   and the partial unique index stay: they are still true and harmless;
-- - private.external_calendars_before_write(): it no longer clears is_new_events_target
--   silently (#277), so that an insert or an update that asks for true is refused by the
--   check instead of being changed into false (CA-1: «fails»). Nobody writes true any more:
--   set_new_events_calendar() is no longer executable by the API roles (grants migration)
--   and finds no eligible calendar, and the automatic choice of external_calendars_after_write
--   never runs (no calendar is «Entrata e uscita»). Every other rule of the trigger is
--   unchanged (name normalised, read only → «Solo in entrata», fields that never change,
--   position at the provider cleared, at most 50 calendars per account), still security
--   invoker with an empty search_path and without any call to the schema private (#277).
--
-- No table, column or index is created; no new personal data.

alter table public.external_calendars
  alter column direction set default 'incoming';

alter table public.external_calendars
  add constraint external_calendars_direction_incoming check (direction = 'incoming'),
  add constraint external_calendars_no_new_events_target check (not is_new_events_target);

create or replace function private.external_calendars_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Maximum number of calendars of an account (#34 §7): the only place of this number in
  -- the database.
  c_max_calendars constant integer := 50;
  v_count integer;
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));

  if new.is_read_only and (tg_op = 'INSERT' or not old.is_read_only) then
    new.direction := 'incoming';
  end if;

  if tg_op = 'UPDATE' then
    if new.household_id is distinct from old.household_id
       or new.member_id is distinct from old.member_id
       or new.account_id is distinct from old.account_id
       or new.provider_calendar_id is distinct from old.provider_calendar_id then
      raise exception 'this calendar field cannot be changed' using errcode = '42501';
    end if;

    -- Switched off, or a different filter of the incoming events (#295): the next
    -- synchronisation reads everything again.
    if (old.is_enabled and not new.is_enabled)
       or new.weekdays_only is distinct from old.weekdays_only then
      new.sync_cursor := null;
    end if;
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.external_calendars:' || new.account_id::text, 0));

  if exists (
    select 1
    from public.external_calendars c
    where c.account_id = new.account_id
      and c.provider_calendar_id = new.provider_calendar_id
  ) then
    return new;
  end if;

  select count(*) into v_count
  from public.external_calendars c
  where c.account_id = new.account_id;

  if v_count >= c_max_calendars then
    raise exception 'external calendar limit reached' using errcode = 'FN009';
  end if;

  return new;
end;
$$;
