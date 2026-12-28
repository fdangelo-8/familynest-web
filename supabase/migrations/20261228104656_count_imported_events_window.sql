-- Issue #1111 (for #554 A21 Primo avvio, R1): count_imported_events() with an end.
-- Step 3 of Primo avvio shows, under a linked provider, «<N> impegni nelle prossime quattro
-- settimane»: the imported events of the caller from midnight of today (Rome) to midnight
-- of the 28th day after (excluded). The page sends both instants.
--
-- New signature count_imported_events(p_from timestamptz, p_to timestamptz default null):
-- - p_to null (or not sent): exactly as before, every imported event from p_from on
--   (Onboarding · Pronto keeps calling it with p_from only);
-- - p_to given: only the events with p_from <= starts_at < p_to;
-- - p_to not finite or not after p_from: 22023.
-- Everything else is unchanged: only the accounts of the caller, only numbers per provider
-- (no title, time, calendar or email), a provider with accounts but no event gives 0, no
-- row without accounts or without household, 42501 without a session, 22023 without a
-- finite p_from.
--
-- The old one-argument function is dropped, not kept next to the new one: with both, a
-- call with p_from only would be ambiguous for PostgREST and for SQL. Dropping it drops its
-- grants too; the grants of the new function are in the next migration
-- (count_imported_events_window_grants). Nothing depends on the old function (no view, no
-- other function).

drop function if exists public.count_imported_events(timestamptz);

create function public.count_imported_events(p_from timestamptz, p_to timestamptz default null)
returns table (provider public.calendar_provider, event_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function count_imported_events' using errcode = '42501';
  end if;
  if p_from is null or not isfinite(p_from) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;
  if p_to is not null and (not isfinite(p_to) or p_to <= p_from) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  v_member_id := private.current_member_id();
  if v_member_id is null then
    return;
  end if;

  return query
    select
      a.provider,
      count(e.id)::integer
    from public.calendar_accounts a
    left join public.external_calendars c on c.account_id = a.id
    left join public.event_external_links l on l.calendar_id = c.id and l.origin = 'imported'
    left join public.events e
      on e.id = l.event_id
     and e.starts_at >= p_from
     and (p_to is null or e.starts_at < p_to)
    where a.member_id = v_member_id
    group by a.provider
    order by min(a.connected_at), a.provider;
end;
$$;

comment on function public.count_imported_events(timestamptz, timestamptz) is
  'Onboarding · Pronto and Primo avvio: imported events of the caller per provider, from p_from on, before p_to when given (#1111).';
