-- The outbox of the linked calendars is gone. Since #1112 the linked calendars are read only
-- and nothing queues rows; #1149 dropped the three functions of the synchronisation service
-- on the outbox; #1318 drops the table calendar_outbox, its type calendar_outbox_action and
-- the two functions of «Anche su» and «Dove vanno i nuovi impegni», and rewrites without the
-- outbox the two functions that still read it.
-- This test proves that (on the catalog of the migrated database):
-- - CA-5: the table, the type and the five functions are gone, with every overload;
-- - CA-6: no function of any schema names calendar_outbox in its source;
-- - CA-13: the trigger of external_calendars still removes the detail of a violation of
--   class 23 (private.raise_without_detail), and is still a security definer with an empty
--   search_path;
-- - get_event_calendar_link keeps its signature, its six columns, stable, security definer,
--   the empty search_path and its grants (the rows it gives: linked_calendars.test.sql,
--   CA-7 … CA-11).
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---------------------------------------------------------------------------
-- CA-5: nothing of the outbox is left
-- ---------------------------------------------------------------------------
select ok(
  to_regprocedure('public.claim_calendar_outbox_items(integer, boolean, uuid, timestamptz)') is null,
  '#1149: claim_calendar_outbox_items() is gone'
);
select ok(
  to_regprocedure('public.complete_calendar_outbox_item(uuid, text, text, uuid)') is null,
  '#1149: complete_calendar_outbox_item() is gone'
);
select ok(
  to_regprocedure('public.fail_calendar_outbox_item(uuid, timestamptz, uuid)') is null,
  '#1149: fail_calendar_outbox_item() is gone'
);
select is(
  (select count(*)::integer from pg_proc p
   where p.proname in ('claim_calendar_outbox_items', 'complete_calendar_outbox_item', 'fail_calendar_outbox_item',
                       'set_event_also_on', 'set_new_events_calendar')),
  0,
  'CA-5 #1318: no overload of the five functions is left, in any schema (set_event_also_on and set_new_events_calendar included)'
);
select ok(
  to_regclass('public.calendar_outbox') is null
  and not exists (select 1 from pg_class c where c.relname = 'calendar_outbox'),
  'CA-5 #1318: the table calendar_outbox is gone, in every schema'
);
select ok(
  to_regtype('public.calendar_outbox_action') is null
  and not exists (select 1 from pg_type t where t.typname in ('calendar_outbox_action', '_calendar_outbox_action')),
  'CA-5 #1318: the type calendar_outbox_action is gone (and its array type)'
);
select is_empty(
  $$ select c.relname from pg_class c where c.relname like 'calendar\_outbox\_%' $$,
  'CA-5 #1318: no index or sequence of the outbox is left'
);

-- ---------------------------------------------------------------------------
-- CA-6: no function names the outbox
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p where p.prosrc ilike '%calendar\_outbox%' $$,
  'CA-6 #1318: no function of any schema names calendar_outbox in its source'
);

-- ---------------------------------------------------------------------------
-- CA-13: external_calendars_after_write keeps the handler of #706
-- ---------------------------------------------------------------------------
select ok(
  (select strpos(p.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') > 0
   from pg_proc p where p.oid = 'private.external_calendars_after_write()'::regprocedure),
  'CA-13 #1318: external_calendars_after_write() still raises a violation without its detail'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.external_calendars_after_write()'::regprocedure),
  'external_calendars_after_write() is still a security definer with an empty search_path'
);
select has_trigger(
  'public', 'external_calendars', 'external_calendars_after_write',
  'the trigger external_calendars_after_write is still on external_calendars'
);

-- ---------------------------------------------------------------------------
-- get_event_calendar_link: same signature, same rules
-- ---------------------------------------------------------------------------
select ok(
  (select p.proargnames = array['p_event_id', 'is_imported', 'is_sent', 'provider', 'calendar_id',
                                'calendar_name', 'visibility_overridden']::text[]
          and p.proallargtypes::regtype[] = array['uuid', 'boolean', 'boolean', 'public.calendar_provider',
                                                  'uuid', 'text', 'boolean']::regtype[]
          and p.proretset
   from pg_proc p where p.oid = 'public.get_event_calendar_link(uuid)'::regprocedure),
  'get_event_calendar_link(uuid) still returns the same six columns'
);
select ok(
  (select p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.get_event_calendar_link(uuid)'::regprocedure),
  'get_event_calendar_link(uuid) is still stable, security definer, with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.get_event_calendar_link(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_event_calendar_link(uuid)', 'execute')
  and not exists (
    select 1
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid = 'public.get_event_calendar_link(uuid)'::regprocedure
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  ),
  'get_event_calendar_link(uuid): still executable by authenticated, not by anon nor by public'
);

select * from finish();
rollback;
