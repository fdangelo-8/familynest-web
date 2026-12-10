-- Errors without personal data in the detail (#706): the functions in sql that write as the
-- owner, and the entry points of the pg_cron jobs. See 20261210075426_raise_without_detail.sql.
--
-- A function in sql cannot catch errors: the three that write as the owner are rewritten in
-- plpgsql with the same statements, signature and volatility (create or replace keeps owner
-- and grants), plus the handler of class 23.

-- Same update as 20261105121817_linked_calendars_functions_and_triggers.sql.
create or replace function private.mark_imported_visibility_overridden(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.event_external_links l
  set visibility_overridden = true
  from public.events e
  where l.event_id = p_event_id
    and l.origin = 'imported'
    and not l.visibility_overridden
    and e.id = l.event_id
    and e.author_member_id = (select private.current_member_id());
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- Same statements as 20261113042632_calendar_outbox_claim_functions.sql.
create or replace function private.queue_sent_event_update(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.calendar_outbox o
  set changed_while_claimed = (o.changed_while_claimed or o.claimed_until is not null)
  where o.event_id = p_event_id;

  insert into public.calendar_outbox (household_id, calendar_id, action, event_id, provider_event_id)
  select l.household_id, l.calendar_id, 'update', l.event_id, l.provider_event_id
  from public.event_external_links l
  where l.event_id = p_event_id
    and l.origin = 'sent'
  on conflict (event_id) where event_id is not null do nothing;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- Same delete as the current definition (lock of the rows with skip locked).
create or replace function private.purge_removed_shopping_items()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.removed_shopping_items r
  where r.id in (
    select x.id
    from private.removed_shopping_items x
    where x.removed_at < now() - private.shopping_items_undo_window()
    for update skip locked
  );
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- Entry points of pg_cron: they run as postgres, the owner of the tables. The jobs of the
-- account (private.run_scheduled_account_jobs) already catch every error and log only the
-- SQLSTATE: unchanged. The others get the same handler; the job still stops on the error.
select private.add_errors_without_detail('private.run_scheduled_calendar_jobs(timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.run_scheduled_notification_jobs(timestamp with time zone)'::regprocedure);
select private.add_errors_without_detail('private.run_scheduled_gamification_jobs(timestamp with time zone)'::regprocedure);

-- Same call as the current definition in sql.
create or replace function private.run_scheduled_wishlist_cleanup()
returns integer
language plpgsql
set search_path = ''
as $$
begin
  return private.purge_past_wishlist_occasions((now() at time zone 'Europe/Rome')::date, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
