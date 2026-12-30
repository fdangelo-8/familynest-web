-- Issue #1318 (after #1149 and #1324): the table calendar_outbox goes away. Since #1112 the
-- linked calendars are read only: nothing queues rows (linked_calendars_read_only_drop_send_
-- triggers), linked_calendars_read_only_data emptied the table and #1149 dropped the
-- functions of the synchronisation service on it. Since #1324 no test of the app reads it.
--
-- In this order:
-- 1. get_event_calendar_link(uuid) no longer reads the outbox: the branch «union all ... from
--    calendar_outbox» (an event waiting to be created at the provider) is removed. Signature,
--    six columns, stable, security definer, empty search_path, grants (execute for
--    authenticated only) and the rule of access do not change. event_external_links has
--    unique (event_id): at most one source per event, as before. What Dettaglio impegno shows
--    does not change: the branch could only give is_imported = false and is_sent = true, and
--    no page reads is_sent; the outbox was empty anyway.
-- 2. private.external_calendars_after_write() no longer deletes from the outbox (calendar
--    switched off; calendar set to «Solo in entrata»). Every other rule stays, and so does the
--    handler of class 23 added by 20261210075433_errors_without_detail_calendar.sql
--    (private.raise_without_detail). create or replace keeps the trigger and the grants.
-- 3. set_event_also_on(uuid, boolean) and set_new_events_calendar(uuid) are dropped: no API
--    role executes them since linked_calendars_read_only_grants and the app does not call
--    them. Their privileges go with them.
-- 4. The table calendar_outbox (with its indexes, constraints and RLS; it never had a policy)
--    and then the type calendar_outbox_action, used only by the table, are dropped, without
--    cascade: if anything else still depended on them the migration would fail.
--
-- Out of scope: the column is_new_events_target, the values two_way and sent of the types,
-- the column is_sent of get_event_calendar_link. No personal data is read, copied or changed;
-- no policy is created.

-- ---------------------------------------------------------------------------
-- 1. RPC (read): the external calendar of one event, for Dettaglio impegno (#34 §15, §16).
-- One row when the caller sees the event in full (the rule of private.can_read_event:
-- «Tutto il Nest», or author, escort, participant), no row otherwise (unknown id, other
-- household, «Occupato» or «Solo io» of the others):
-- - is_imported: the event arrived from an external calendar: read only for everybody
--   (no «Modifica» of the content, no «Elimina impegno»), for every reader;
-- - only for the author (null for everybody else, so that the other adults never learn the
--   provider nor the name of a calendar, #34 §1, §13):
--   - is_sent: linked as sent with «Anche su» (since #1112 no event is sent any more);
--   - provider, calendar_id, calendar_name: where it comes from or where it was sent;
--   - visibility_overridden: the author changed «Chi lo vede» of this imported event.
-- The generated types say `boolean` and `string` for these columns, but they can be null
-- (lesson of #96).
-- ---------------------------------------------------------------------------
create or replace function public.get_event_calendar_link(p_event_id uuid)
returns table (
  is_imported boolean,
  is_sent boolean,
  provider public.calendar_provider,
  calendar_id uuid,
  calendar_name text,
  visibility_overridden boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
  v_event public.events;
  v_is_author boolean;
begin
  v_member_id := private.current_member_id();
  if v_member_id is null or p_event_id is null then
    return;
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id
    and e.household_id = (select public.current_household_id());

  if not found or not private.can_read_event(v_event.id) then
    return;
  end if;

  v_is_author := v_event.author_member_id is not distinct from v_member_id;

  return query
    with source as (
      select
        (l.origin = 'imported') as is_imported,
        (l.origin = 'sent') as is_sent,
        a.provider,
        c.id as calendar_id,
        c.name as calendar_name,
        l.visibility_overridden
      from public.event_external_links l
      join public.external_calendars c on c.id = l.calendar_id
      join public.calendar_accounts a on a.id = c.account_id
      where l.event_id = v_event.id
    ),
    first_source as (
      select s.*
      from source s
      limit 1
    )
    select
      coalesce((select f.is_imported from first_source f), false),
      case when v_is_author then coalesce((select f.is_sent from first_source f), false) end,
      case when v_is_author then (select f.provider from first_source f) end,
      case when v_is_author then (select f.calendar_id from first_source f) end,
      case when v_is_author then (select f.calendar_name from first_source f) end,
      case when v_is_author then coalesce((select f.visibility_overridden from first_source f), false) end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. After insert and update of external_calendars, in the same operation as the change
-- (#34 §3, §5):
-- - switched off: the events imported from it are deleted (whatever their visibility); the
--   copies sent there with «Anche su» stay at the provider, but FamilyNest no longer
--   follows them (links deleted);
-- - set to «Solo in entrata»: the same for the copies sent there;
-- - new visibility: every event already imported from it takes it, except those whose
--   visibility the author changed one by one; an event private at the provider stays at
--   most «Occupato»;
-- - «Solo giorni feriali» switched on: the imported events starting on Saturday or Sunday
--   (Europe/Rome) are deleted (switched off: they come back with the next
--   synchronisation);
-- - a calendar that becomes eligible for «Dove vanno i nuovi impegni» (switched on, «Entrata
--   e uscita», writable) becomes the choice of its adult when the adult has none (since
--   #1112 the constraints of external_calendars leave no calendar eligible).
-- A violation of class 23 is raised again without its detail (#706,
-- private.raise_without_detail).
-- Security definer: the imported events are those of the adult, but the links are not
-- writable by the app.
-- ---------------------------------------------------------------------------
create or replace function private.external_calendars_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.is_enabled and not new.is_enabled then
      -- Imported events go with their links (trigger of event_external_links).
      delete from public.event_external_links l
      where l.calendar_id = new.id;
    elsif old.direction = 'two_way' and new.direction = 'incoming' then
      delete from public.event_external_links l
      where l.calendar_id = new.id
        and l.origin = 'sent';
    end if;

    if new.is_enabled and new.visibility is distinct from old.visibility then
      update public.events e
      set visibility = private.imported_event_visibility(new.visibility, l.is_private_on_provider)
      from public.event_external_links l
      where l.calendar_id = new.id
        and l.origin = 'imported'
        and not l.visibility_overridden
        and e.id = l.event_id
        and e.visibility is distinct from private.imported_event_visibility(new.visibility, l.is_private_on_provider);
    end if;

    if new.is_enabled and new.weekdays_only and not old.weekdays_only then
      delete from public.events e
      using public.event_external_links l
      where l.calendar_id = new.id
        and l.origin = 'imported'
        and e.id = l.event_id
        and extract(isodow from (e.starts_at at time zone 'Europe/Rome')) in (6, 7);
    end if;
  end if;

  if private.external_calendar_is_target_eligible(new)
     and (tg_op = 'INSERT' or not private.external_calendar_is_target_eligible(old)) then
    -- Lock per adult (LEZIONI #192): two calendars switched on together are serialised, so
    -- the second one sees the first choice and never hits the unique index.
    perform pg_advisory_xact_lock(hashtextextended('public.external_calendars.target:' || new.member_id::text, 0));

    if not exists (
      select 1
      from public.external_calendars t
      where t.member_id = new.member_id
        and t.is_new_events_target
    ) then
      update public.external_calendars c
      set is_new_events_target = true
      where c.id = new.id;
    end if;
  end if;

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The two functions of «Anche su» and «Dove vanno i nuovi impegni», executable by no API
-- role since #1112.
-- ---------------------------------------------------------------------------
drop function if exists public.set_event_also_on(uuid, boolean);
drop function if exists public.set_new_events_calendar(uuid);

-- ---------------------------------------------------------------------------
-- 4. The outbox and its type.
-- ---------------------------------------------------------------------------
drop table if exists public.calendar_outbox;
drop type if exists public.calendar_outbox_action;
