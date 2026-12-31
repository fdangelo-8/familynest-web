-- Issue #1353 (from the review of PR #1352): the events imported from the linked calendars
-- are deleted by age, also when the synchronisation does not work.
--
-- Until now an imported event that ended more than 30 days ago was deleted only by
-- sync_external_calendar_events() («Out of the window in the past»), that is only when a
-- synchronisation of its calendar worked. An account in «Ricollega», a calendar that always
-- fails, a calendar switched off, or an account whose synchronisation is suspended (#1244)
-- kept its old events without any limit of time.
--
-- private.purge_old_imported_events(p_now), run every hour by the pg_cron job of the
-- schedule_imported_events_purge migration, deletes every imported event (link with
-- origin = 'imported') that ends at or before p_now - 30 days: the same rule and the same
-- edge as the synchronisation (an event is kept while ends_at > p_at - 30 days). Deleting
-- the event deletes its link, its people, viewers and the other rows that cascade with it,
-- exactly as when the synchronisation deletes it. The events created in FamilyNest (no
-- imported link) are never touched.
--
-- Only the past edge of the window. The future edge (12 months after) needs no job: the
-- synchronisation never writes an event that starts 12 months or more after its p_at, and
-- time only moves forward, so a saved event only gets nearer to the window, never further
-- out of it. An event beyond 12 months could only come from a synchronisation with a p_at
-- in the future, which is not an age rule (and the next synchronisation that works removes
-- it with the complete list).
--
-- Concurrency with a synchronisation in progress: the synchronisation locks the row of its
-- calendar (select ... for update) before it writes the events. The purge takes the same
-- lock, calendar by calendar, with «skip locked»: a calendar that is being synchronised
-- right now is skipped (the synchronisation itself deletes the same old events, and the
-- next run of the job tries again), and a synchronisation that starts while the purge works
-- on its calendar waits for the end of the purge. So the purge never deletes an event that
-- a synchronisation in progress is moving back inside the window. Same lock order as the
-- synchronisation: calendar first, then its events.
--
-- Errors: 22004 without p_now; 22023 'invalid instant' for an infinite p_now or a p_now
-- after now() (it would delete events still inside the window).
-- Security invoker with an empty search_path, like the other purges of pg_cron
-- (purge_shop_link_reads, purge_calendar_link_attempts): it runs as the role that calls it,
-- postgres for pg_cron (owner of the tables), and no API role can execute it, not even the
-- administrative key (lesson: the global work runs only from the pg_cron job, through a
-- private function). Returns how many events it deleted; nothing about the events is logged
-- or returned.

create or replace function private.purge_old_imported_events(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  -- The past edge of the window of sync_external_calendar_events().
  c_past constant interval := interval '30 days';
  v_calendar_id uuid;
  v_rows integer;
  v_deleted integer := 0;
begin
  if p_now is null then
    raise exception 'the reference time is required' using errcode = '22004';
  end if;

  if not isfinite(p_now) or p_now > now() then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  for v_calendar_id in
    select distinct l.calendar_id
    from public.event_external_links l
    join public.events e on e.id = l.event_id
    where l.origin = 'imported'
      and e.ends_at <= p_now - c_past
    order by l.calendar_id
  loop
    -- A synchronisation in progress holds this lock: skip the calendar this time.
    perform 1
    from public.external_calendars c
    where c.id = v_calendar_id
    for update skip locked;

    continue when not found;

    delete from public.events e
    using public.event_external_links l
    where l.calendar_id = v_calendar_id
      and l.origin = 'imported'
      and e.id = l.event_id
      and e.ends_at <= p_now - c_past;
    get diagnostics v_rows = row_count;
    v_deleted := v_deleted + v_rows;
  end loop;

  return v_deleted;
end;
$$;

-- No API role executes it until (and after) the grants migration.
revoke execute on function private.purge_old_imported_events(timestamptz)
  from public, anon, authenticated, service_role;
