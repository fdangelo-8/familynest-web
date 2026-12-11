-- DB-7 «Anteprima» (issue #516): CA-43 … CA-47.
-- Created here, as database owner, before any session (users 51603000-…):
--   Nest A «Casa Prova A»: A1 «Anna» (administrator), A2 «Aldo»;
--   Nest B «Casa Prova B»: B1 «Bea».
-- Features in preview: «menu-settimana» until 7 days from today (Europe/Rome), «vecchia»
-- ended yesterday.
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

-- The SQLSTATE of a statement, or 'ok'. Created in pg_temp: gone with the session.
create function pg_temp.state_of(p_sql text)
returns text
language plpgsql
as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('51603000-0000-4000-8000-0000000000' || u.n)::uuid,
       'authenticated', 'authenticated', 'prev-' || u.n || '@example.com', '{}'::jsonb, now() - interval '90 days', now()
from (values ('a1'), ('a2'), ('b1')) as u (n);

insert into public.households (id, name, household_type)
values
  ('51603100-0000-4000-8000-00000000000a', 'Casa Prova A', 'family_with_children'),
  ('51603100-0000-4000-8000-00000000000b', 'Casa Prova B', 'family_with_children');

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values
  ('51603200-0000-4000-8000-0000000000a1', '51603100-0000-4000-8000-00000000000a', 'adult', 'Anna', 'pomodoro',
   '51603000-0000-4000-8000-0000000000a1', true, now() - interval '90 days', now() - interval '90 days'),
  ('51603200-0000-4000-8000-0000000000a2', '51603100-0000-4000-8000-00000000000a', 'adult', 'Aldo', 'glicine',
   '51603000-0000-4000-8000-0000000000a2', false, now() - interval '89 days', now() - interval '90 days'),
  ('51603200-0000-4000-8000-0000000000b1', '51603100-0000-4000-8000-00000000000b', 'adult', 'Bea', 'pomodoro',
   '51603000-0000-4000-8000-0000000000b1', true, now() - interval '88 days', now() - interval '88 days');

insert into public.preview_features (key, name, spaces_href, ends_on)
values
  ('menu-settimana', 'Menu della settimana', '/spazi/menu', (now() at time zone 'Europe/Rome')::date + 7),
  ('vecchia', 'Prova finita', null, (now() at time zone 'Europe/Rome')::date - 1);

-- Limits of preview_features.
select is(
  (select array_agg(pg_temp.state_of(format(
     $f$ insert into public.preview_features (key, name, spaces_href, ends_on) values (%L, %L, %L, current_date) $f$,
     x.key, x.name, x.href)) order by x.n)
   from (values
     (1, 'Con Maiuscole', 'N', null),
     (2, repeat('k', 41), 'N', null),
     (3, 'chiave', repeat('n', 41), null),
     (4, 'chiave', 'N', '//x'),
     (5, 'chiave', ' N', null),
     (6, 'chiave', repeat('n', 40), '/spazi/menu')
   ) as x (n, key, name, href)),
  array['23514', '23514', '23514', '23514', '23514', 'ok'],
  'preview_features: key, name and path checked (40 characters saved)'
);
delete from public.preview_features where key = 'chiave';

-- ---------------------------------------------------------------------------
-- Outside the group
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at, g.enabled_by_name) from public.get_preview_group() g),
  row(false, null::timestamptz, null::text),
  'Nest A outside the group: enabled false'
);
select is(
  (select count(*)::integer from public.list_active_preview_features()),
  0,
  'outside the group: no feature'
);
select is(
  pg_temp.state_of($$ select public.answer_preview('menu-settimana', 'ok') $$),
  'P0002',
  'outside the group: no answer (P0002)'
);

-- ---------------------------------------------------------------------------
-- CA-43: A2 turns the group on
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at = now(), g.enabled_by_name) from public.set_preview_group(true) g),
  row(true, true, 'Aldo'::text),
  'CA-43: A2 turns the group on'
);
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at = now(), g.enabled_by_name) from public.get_preview_group() g),
  row(true, true, 'Aldo'::text),
  'CA-43: A1 sees enabled, the name of A2 and the date'
);
select is(
  (select row(g.enabled, g.enabled_by_name) from public.set_preview_group(true) g),
  row(true, 'Aldo'::text),
  'on again by A1: unchanged (idempotent, still A2)'
);
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at, g.enabled_by_name) from public.get_preview_group() g),
  row(false, null::timestamptz, null::text),
  'CA-43: B1 sees enabled false and nothing of Nest A'
);
reset role;
select is(
  (select count(*)::integer from public.household_preview_groups g where g.household_id = '51603100-0000-4000-8000-00000000000a'),
  1,
  'one row for Nest A'
);

-- ---------------------------------------------------------------------------
-- CA-44, CA-45: features and answers
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(row(f.key, f.name, f.spaces_href, f.my_answer)::text) from public.list_active_preview_features() f),
  array['(menu-settimana,"Menu della settimana",/spazi/menu,)'],
  'CA-44: A1 receives the active feature, not the one ended yesterday'
);
select is(
  pg_temp.state_of($$ select public.answer_preview('vecchia', 'ok') $$),
  'P0002',
  'CA-44: an ended feature cannot be answered'
);
select is(public.answer_preview('menu-settimana', 'ok'), 'ok'::public.preview_answer, 'CA-45: A1 answers ok');
select is(public.answer_preview('menu-settimana', 'problem'), 'problem'::public.preview_answer, 'CA-45: then problem');
select is(
  (select f.my_answer from public.list_active_preview_features() f where f.key = 'menu-settimana'),
  'problem'::public.preview_answer,
  'CA-45: A1 sees his answer'
);
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select f.my_answer from public.list_active_preview_features() f where f.key = 'menu-settimana'),
  null::public.preview_answer,
  'A2 does not see the answer of A1'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ select public.answer_preview('inesistente', 'ok') $q$),
     (2, $q$ select public.answer_preview(null, 'ok') $q$),
     (3, $q$ select public.answer_preview('menu-settimana', null) $q$),
     (4, 'select public.set_preview_group(null)')
   ) as x (n, sql)),
  array['P0002', '22004', '22004', '22004'],
  'a missing feature: P0002; null arguments: 22004'
);
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select count(*)::integer from public.list_active_preview_features()),
  0,
  'CA-44: B1 (Nest outside) does not receive it'
);
select is(
  pg_temp.state_of($$ select public.answer_preview('menu-settimana', 'ok') $$),
  'P0002',
  'CA-45: B1 with the same key: P0002'
);
reset role;
select is(
  (select array_agg(row(a.member_id, a.household_id, a.answer)::text)
   from public.preview_feedback a join public.preview_features f on f.id = a.feature_id
   where f.key = 'menu-settimana'),
  array['(51603200-0000-4000-8000-0000000000a1,51603100-0000-4000-8000-00000000000a,problem)'],
  'CA-45: one row only, of A1, with problem'
);

-- CA-44: after ends_on.
update public.preview_features set ends_on = (now() at time zone 'Europe/Rome')::date - 1 where key = 'menu-settimana';
set local role authenticated;
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::integer from public.list_active_preview_features()),
  0,
  'CA-44: Nest A after ends_on does not receive it'
);
reset role;
update public.preview_features set ends_on = (now() at time zone 'Europe/Rome')::date where key = 'menu-settimana';
set local role authenticated;
select is(
  (select count(*)::integer from public.list_active_preview_features()),
  1,
  'the last day (ends_on today in Europe/Rome) it is still active'
);

-- ---------------------------------------------------------------------------
-- CA-46: A2 turns the group off
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at, g.enabled_by_name) from public.set_preview_group(false) g),
  row(false, null::timestamptz, null::text),
  'CA-46: A2 turns the group off'
);
select is(
  (select row(g.enabled) from public.set_preview_group(false) g),
  row(false),
  'off twice: no error'
);
reset role;
select is(
  (select row((select count(*)::integer from public.household_preview_groups g where g.household_id = '51603100-0000-4000-8000-00000000000a'),
              (select count(*)::integer from public.preview_feedback a where a.member_id = '51603200-0000-4000-8000-0000000000a1')))
  ,
  row(0, 1),
  'CA-46: the row of the group is gone, the answer of A1 stays'
);

-- ---------------------------------------------------------------------------
-- CA-47: A2 turns it on and leaves the household
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select g.enabled_by_name from public.set_preview_group(true) g),
  'Aldo',
  'CA-47: A2 turns the group on again'
);
select isnt_empty(
  $$ delete from public.household_members m where m.id = '51603200-0000-4000-8000-0000000000a2' returning m.id $$,
  'CA-47: A2 leaves the household («Esci dalla casa»)'
);
set local request.jwt.claims to '{"sub":"51603000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(g.enabled, g.enabled_at = now(), g.enabled_by_name) from public.get_preview_group() g),
  row(true, true, null::text),
  'CA-47: the household stays in the group, enabled_by_name is null'
);
reset role;

select * from finish();
rollback;
