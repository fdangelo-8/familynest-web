-- DB-7 «Novità» (issue #516): CA-1 … CA-19.
-- Created here, as database owner, before any session (users 51601000-…):
--   Nest A «Casa Prova A»: A1 (account 60 days old), A2 (account 59 days old);
--   Nest B «Casa Prova B»: B1 «Bea» (account 58 days old);
--   L: an account created 5 minutes ago, without a household (CA-9).
-- Releases: U1 small 40 days ago (with the proposal PB of B1), U2 small 1 hour ago, F major
-- in one hour (with one highlight); later M1 major 50 minutes ago and M2 major 40 minutes ago
-- (highlights written out of order; the second one with the proposal PB).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(70);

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

-- The SQLSTATE of a statement followed by the check of the deferred constraint triggers of
-- the releases (as at the end of the transaction), or 'ok'.
create function pg_temp.state_at_commit(p_sql text)
returns text
language plpgsql
as $$
begin
  execute p_sql;
  set constraints public.app_releases_highlights_count, public.app_release_highlights_count immediate;
  set constraints public.app_releases_highlights_count, public.app_release_highlights_count deferred;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;

create temp table notifications_before as select count(*) as n from public.notifications;
grant select on notifications_before to authenticated;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '51601000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated',
   'news-a1@example.com', '{}', now() - interval '60 days', now()),
  ('00000000-0000-0000-0000-000000000000', '51601000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated',
   'news-a2@example.com', '{}', now() - interval '59 days', now()),
  ('00000000-0000-0000-0000-000000000000', '51601000-0000-4000-8000-0000000000b1', 'authenticated', 'authenticated',
   'news-b1@example.com', '{}', now() - interval '58 days', now()),
  ('00000000-0000-0000-0000-000000000000', '51601000-0000-4000-8000-0000000000c1', 'authenticated', 'authenticated',
   'news-late@example.com', '{}', now() - interval '5 minutes', now());

insert into public.households (id, name, household_type)
values
  ('51601100-0000-4000-8000-00000000000a', 'Casa Prova A', 'family_with_children'),
  ('51601100-0000-4000-8000-00000000000b', 'Casa Prova B', 'family_with_children');

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values
  ('51601200-0000-4000-8000-0000000000a1', '51601100-0000-4000-8000-00000000000a', 'adult', 'Anna', 'pomodoro',
   '51601000-0000-4000-8000-0000000000a1', true, now() - interval '60 days', now() - interval '60 days'),
  ('51601200-0000-4000-8000-0000000000a2', '51601100-0000-4000-8000-00000000000a', 'adult', 'Aldo', 'glicine',
   '51601000-0000-4000-8000-0000000000a2', false, now() - interval '59 days', now() - interval '60 days'),
  ('51601200-0000-4000-8000-0000000000b1', '51601100-0000-4000-8000-00000000000b', 'adult', 'Bea', 'pomodoro',
   '51601000-0000-4000-8000-0000000000b1', true, now() - interval '58 days', now() - interval '58 days');

-- PB: a released proposal of B1 with the name on.
insert into public.feature_proposals (id, author_user_id, title, body, status, published_at, released_at, thank_by_name, thank_by_name_changed_at)
values ('51601300-0000-4000-8000-0000000000b1', '51601000-0000-4000-8000-0000000000b1', 'Spesa per negozio', '',
        'released', now() - interval '45 days', now() - interval '41 days', true, now() - interval '50 days');

insert into public.app_releases (id, published_at, kind, title, body, headline, try_path, proposal_id)
values
  ('51601400-0000-4000-8000-000000000001', now() - interval '40 days', 'small', 'La spesa per negozio',
   'Dividi la lista per negozio.', 'La spesa per negozio', '/casa/spesa', '51601300-0000-4000-8000-0000000000b1'),
  ('51601400-0000-4000-8000-000000000002', now() - interval '1 hour', 'small', 'Il calendario della scuola',
   'Le vacanze della regione.', 'Il calendario della scuola', '/calendario', null),
  ('51601400-0000-4000-8000-0000000000ff', now() + interval '1 hour', 'major', 'Futura', 'Non ancora.',
   'Futura', null, null);
insert into public.app_release_highlights (release_id, position, icon, title, line)
values ('51601400-0000-4000-8000-0000000000ff', 1, 'sun', 'Futura', 'Non ancora.');

-- ---------------------------------------------------------------------------
-- CA-1, CA-2: lengths and paths of a release
-- ---------------------------------------------------------------------------
select is(
  pg_temp.state_of($$ insert into public.app_releases (published_at, kind, title, body, headline)
                      values (now(), 'small', 'T', 'B', repeat('h', 41)) $$),
  '23514', 'CA-1: a headline of 41 characters is refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_releases (published_at, kind, title, body, headline)
                      values (now(), 'small', 'T', 'B', '') $$),
  '23514', 'CA-1: an empty headline is refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_releases (published_at, kind, title, body, headline)
                      values (now(), 'small', 'T', 'B', ' Titolo ') $$),
  '23514', 'CA-1: a headline with spaces around is refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_releases (id, published_at, kind, title, body, headline)
                      values ('51601400-0000-4000-8000-0000000000e1', now() - interval '400 days', 'small', 'T', 'B', repeat('h', 40)) $$),
  'ok', 'CA-1: a headline of 40 characters is saved'
);
delete from public.app_releases where id = '51601400-0000-4000-8000-0000000000e1';

select is(
  pg_temp.state_of($$ insert into public.app_releases (published_at, kind, title, body, headline)
                      values (now(), 'small', repeat('t', 61), 'B', 'H') $$),
  '23514', 'CA-2: a title of 61 characters is refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_releases (published_at, kind, title, body, headline)
                      values (now(), 'small', 'T', repeat('b', 201), 'H') $$),
  '23514', 'CA-2: a body of 201 characters is refused'
);
select is(
  (select array_agg(pg_temp.state_of(format(
     $f$ insert into public.app_releases (published_at, kind, title, body, headline, try_path)
         values (now(), 'small', 'T', 'B', 'H', %L) $f$, x.path)) order by x.n)
   from (values (1, '//x'), (2, '/a?b'), (3, '/a#b'), (4, 'a'), (5, '/' || repeat('x', 100)), (6, '/a b')) as x (n, path)),
  array['23514', '23514', '23514', '23514', '23514', '23514'],
  'CA-2: the paths //x, /a?b, /a#b, a, 101 characters and with a space are refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_releases (id, published_at, kind, title, body, headline, try_path)
                      values ('51601400-0000-4000-8000-0000000000e2', now() - interval '400 days', 'small', 'T', 'B', 'H', '/calendario') $$),
  'ok', 'CA-2: /calendario is saved'
);
delete from public.app_releases where id = '51601400-0000-4000-8000-0000000000e2';

-- ---------------------------------------------------------------------------
-- CA-3: the rows of the sheet
-- ---------------------------------------------------------------------------
select is(
  (select array_agg(pg_temp.state_of(format(
     $f$ insert into public.app_release_highlights (release_id, position, icon, title, line, proposal_id, credit_topic)
         values ('51601400-0000-4000-8000-0000000000ff', %s, %L, %L, %L, %L, %L) $f$,
     x.pos, x.icon, x.title, x.line, x.proposal, x.topic)) order by x.n)
   from (values
     (1, 2, 'rocket', 'T', 'L', null, null),
     (2, 4, 'sun', 'T', 'L', null, null),
     (3, 2, 'sun', repeat('t', 41), 'L', null, null),
     (4, 2, 'sun', 'T', repeat('l', 91), null, null),
     (5, 2, 'sun', 'T', 'L', '51601300-0000-4000-8000-0000000000b1', null),
     (6, 2, 'sun', 'T', 'L', '51601300-0000-4000-8000-0000000000b1', repeat('c', 41))
   ) as x (n, pos, icon, title, line, proposal, topic)),
  array['23514', '23514', '23514', '23514', '23514', '23514'],
  'CA-3: an unknown icon, position 4, a title of 41, a line of 91, a proposal without topic, a topic of 41 are refused'
);
select is(
  pg_temp.state_of($$ insert into public.app_release_highlights (release_id, position, icon, title, line, proposal_id, credit_topic)
                      values ('51601400-0000-4000-8000-0000000000ff', 2, 'layout-grid', repeat('t', 40), repeat('l', 90),
                              '51601300-0000-4000-8000-0000000000b1', repeat('c', 40)) $$),
  'ok', 'CA-3: the limits (40, 90, 40) and one of the 18 icons are saved'
);
delete from public.app_release_highlights where release_id = '51601400-0000-4000-8000-0000000000ff' and position = 2;

-- ---------------------------------------------------------------------------
-- CA-4: a major release has 1 to 3 rows, a small one none (end of the transaction)
-- ---------------------------------------------------------------------------
select is(
  pg_temp.state_at_commit($$ insert into public.app_releases (published_at, kind, title, body, headline)
                             values (now() - interval '500 days', 'major', 'T', 'B', 'H') $$),
  '23514', 'CA-4: a major release without rows fails at the end of the transaction'
);
select is(
  pg_temp.state_at_commit($$
    with r as (
      insert into public.app_releases (published_at, kind, title, body, headline)
      values (now() - interval '500 days', 'small', 'T', 'B', 'H') returning id
    )
    insert into public.app_release_highlights (release_id, position, icon, title, line)
    select r.id, 1, 'sun', 'T', 'L' from r $$),
  '23514', 'CA-4: a small release with one row fails'
);
select is(
  pg_temp.state_at_commit($$
    with r as (
      insert into public.app_releases (published_at, kind, title, body, headline)
      values (now() - interval '500 days', 'major', 'T', 'B', 'H') returning id
    )
    insert into public.app_release_highlights (release_id, position, icon, title, line)
    select r.id, p, 'sun', 'T', 'L' from r, generate_series(1, 4) p $$),
  '23514', 'CA-4: a major release with 4 rows fails'
);
select is(
  pg_temp.state_at_commit($$
    delete from public.app_release_highlights where release_id = '51601400-0000-4000-8000-0000000000ff' $$),
  '23514', 'CA-4: removing the last row of a major release fails'
);
select is(
  pg_temp.state_at_commit($$
    with r as (
      insert into public.app_releases (id, published_at, kind, title, body, headline)
      values ('51601400-0000-4000-8000-0000000000e3', now() - interval '500 days', 'major', 'T', 'B', 'H') returning id
    )
    insert into public.app_release_highlights (release_id, position, icon, title, line)
    select r.id, p, 'sun', 'T', 'L' from r, generate_series(1, 3) p $$),
  'ok', 'CA-4: a major release with 3 rows is saved'
);
delete from public.app_releases where id = '51601400-0000-4000-8000-0000000000e3';

-- ---------------------------------------------------------------------------
-- CA-9: an account created after U1 and U2
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000c1","role":"authenticated"}';
select is(
  (select row(s.new_count, s.sheet) from public.get_news_status() s),
  row(0, null::jsonb),
  'CA-9: an account created after the releases has nothing new and no sheet (also without a household)'
);

-- ---------------------------------------------------------------------------
-- CA-7, CA-10: A1, never opened
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(s.new_count, s.headline) from public.get_news_status() s),
  row(2, 'Il calendario della scuola'::text),
  'CA-7: two new releases, the headline of the newest (U2)'
);
select is(
  (select array_agg(n.id order by n.published_at desc) from public.get_news() n),
  array['51601400-0000-4000-8000-000000000002', '51601400-0000-4000-8000-000000000001']::uuid[],
  'CA-10: get_news() gives U2 and U1, from the newest, never the future release'
);
select is(
  (select array_agg(n.is_new) from public.get_news() n),
  array[true, true],
  'CA-7: both are new for A1'
);

-- ---------------------------------------------------------------------------
-- CA-5: direct reading
-- ---------------------------------------------------------------------------
select is(
  (select array_agg(r.id order by r.published_at) from public.app_releases r where r.id::text like '51601400%'),
  array['51601400-0000-4000-8000-000000000001', '51601400-0000-4000-8000-000000000002']::uuid[],
  'CA-5: A1 reads directly only the published releases'
);
select is(
  (select count(*)::integer from public.app_release_highlights h where h.release_id = '51601400-0000-4000-8000-0000000000ff'),
  0,
  'CA-5: A1 does not read the rows of a future release'
);
select is(
  pg_temp.state_of($$ select r.proposal_id from public.app_releases r $$),
  '42501', 'CA-5: proposal_id of app_releases is not readable'
);
select is(
  pg_temp.state_of($$ select h.proposal_id from public.app_release_highlights h $$),
  '42501', 'CA-5: proposal_id of app_release_highlights is not readable'
);

-- ---------------------------------------------------------------------------
-- CA-8: A1 opens the Novità
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.mark_news_opened() $$, 'CA-8: A1 opens the Novità');
select is(
  (select row(s.new_count, s.headline) from public.get_news_status() s),
  row(0, null::text),
  'CA-8: nothing new for A1 after the opening'
);
select is(
  (select bool_or(n.is_new) from public.get_news() n),
  false,
  'CA-8: no release is new for A1 any more'
);
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select s.new_count from public.get_news_status() s),
  2,
  'CA-8: for A2 they are still 2 (state per person)'
);
reset role;

-- M1 and M2: two major releases after the opening of A1, new for A2 and B1.
insert into public.app_releases (id, published_at, kind, title, body, headline)
values
  ('51601400-0000-4000-8000-0000000000a1', now() - interval '50 minutes', 'major', 'Gli aiutanti', 'Nonni e babysitter.', 'Gli aiutanti'),
  ('51601400-0000-4000-8000-0000000000a2', now() - interval '40 minutes', 'major', 'I turni', 'Chi porta e chi riprende.', 'I turni');
insert into public.app_release_highlights (release_id, position, icon, title, line, proposal_id, credit_topic)
values
  ('51601400-0000-4000-8000-0000000000a1', 1, 'users', 'Aiutanti', 'Con un link.', null, null),
  ('51601400-0000-4000-8000-0000000000a2', 2, 'shopping-cart', 'Spesa', 'Per negozio.', '51601300-0000-4000-8000-0000000000b1', 'la spesa per negozio'),
  ('51601400-0000-4000-8000-0000000000a2', 1, 'car', 'Turni', 'A turno.', null, null);

-- ---------------------------------------------------------------------------
-- CA-11, CA-17: the sheet of A2
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(s.new_count, s.headline) from public.get_news_status() s),
  row(4, 'I turni'::text),
  'CA-11: four new releases for A2, the headline of M2'
);
select is(
  (select s.sheet ->> 'id' from public.get_news_status() s),
  '51601400-0000-4000-8000-0000000000a2',
  'CA-11: the sheet is the newest major release (M2)'
);
select is(
  (select array_agg(h ->> 'title' order by o) from public.get_news_status() s,
          jsonb_array_elements(s.sheet -> 'highlights') with ordinality as x (h, o)),
  array['Turni', 'Spesa'],
  'CA-11: with its rows in order of position'
);
select is(
  (select s.sheet -> 'highlights' -> 1 from public.get_news_status() s),
  '{"icon": "shopping-cart", "line": "Per negozio.", "title": "Spesa", "credit": "name", "credit_name": "Bea", "credit_topic": "la spesa per negozio"}'::jsonb,
  'CA-17: the row with the proposal and the name on has credit_name and credit_topic'
);
select is(
  (select s.sheet -> 'highlights' -> 0 ->> 'credit' from public.get_news_status() s),
  'none',
  'CA-17: the row without proposal has credit none'
);

-- ---------------------------------------------------------------------------
-- CA-14: the name of B1 in get_news()
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51601400-0000-4000-8000-000000000001'),
  row('name'::text, 'Bea'::text),
  'CA-14: U1 is credited with the current name of B1'
);
reset role;
update public.household_members set name = 'Beatrice' where id = '51601200-0000-4000-8000-0000000000b1';
set local role authenticated;
select is(
  (select n.credit_name from public.get_news() n where n.id = '51601400-0000-4000-8000-000000000001'),
  'Beatrice',
  'CA-14: after the change of name, the new name'
);

-- ---------------------------------------------------------------------------
-- CA-15: B1 turns the name off
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  public.set_proposal_thanks('51601300-0000-4000-8000-0000000000b1', false),
  false,
  'CA-15: B1 turns the name off'
);
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51601400-0000-4000-8000-000000000001'),
  row('anonymous'::text, null::text),
  'CA-15: U1 is now anonymous'
);
select is(
  (select count(*)::integer from public.get_news() n where n::text like '%Beatrice%' or n::text like '%Bea"%'),
  0,
  'CA-15: the name of B1 is in no field of get_news()'
);
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(s.sheet -> 'highlights' -> 1 ->> 'credit', s.sheet -> 'highlights' -> 1 -> 'credit_name')
   from public.get_news_status() s),
  row('anonymous'::text, 'null'::jsonb),
  'CA-17: with the name off the row of the sheet is anonymous, without a name'
);
select is(
  (select count(*)::integer from public.get_news_status() s where s::text like '%Beatrice%'),
  0,
  'CA-17: the name of B1 is not in get_news_status()'
);

-- ---------------------------------------------------------------------------
-- CA-16: no proposal, no ids
-- ---------------------------------------------------------------------------
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51601400-0000-4000-8000-000000000002'),
  row('none'::text, null::text),
  'CA-16: a release without proposal has credit none'
);
select is(
  (select count(*)::integer
   from public.get_news() n
   where n::text ~ '(51601300|51601000|51601200|51601100)' or n::text like '%proposal_id%'),
  0,
  'CA-16: get_news() contains no proposal_id and no id of proposals, accounts, members or households'
);
select is(
  (select count(*)::integer
   from public.get_news_status() s
   where s::text ~ '(51601300|51601000|51601200|51601100)' or s::text like '%proposal_id%'),
  0,
  'CA-16: neither does the sheet of get_news_status()'
);

-- ---------------------------------------------------------------------------
-- CA-12, CA-11, CA-13: the sheet is shown
-- ---------------------------------------------------------------------------
select is(
  pg_temp.state_of($$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-000000000002') $$),
  '55000', 'CA-12: a small release has no sheet'
);
select is(
  pg_temp.state_of($$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000a1') $$),
  '55000', 'CA-12: a major release that is not the newest has no sheet'
);
select is(
  pg_temp.state_of($$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-00000000dead') $$),
  'P0002', 'CA-12: a release that does not exist: P0002'
);
select is(
  pg_temp.state_of($$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000ff') $$),
  'P0002', 'CA-12: a future release: P0002'
);
select is(
  pg_temp.state_of($$ select public.mark_news_sheet_shown(null) $$),
  '22004', 'a null release: 22004'
);
select lives_ok(
  $$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000a2'); select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000a2') $$,
  'CA-12: twice with the right release, no error'
);
select is(
  (select row(s.new_count, s.sheet) from public.get_news_status() s),
  row(4, null::jsonb),
  'CA-11, CA-13: no sheet any more (not the previous one) and the count does not change'
);
reset role;
select is(
  (select count(*)::integer from public.user_news_states s where s.user_id = '51601000-0000-4000-8000-0000000000a2'),
  1,
  'CA-12: one row only in user_news_states'
);

-- ---------------------------------------------------------------------------
-- CA-18: the state is per person
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$ select public.mark_news_opened() $$, 'CA-18: A1 opens the Novità again');
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select row(s.new_count, s.headline, s.sheet ->> 'id') from public.get_news_status() s),
  row(4, 'I turni'::text, '51601400-0000-4000-8000-0000000000a2'::text),
  'CA-18: B1 still has 4 new releases and the sheet'
);
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(s.new_count, s.sheet) from public.get_news_status() s),
  row(4, null::jsonb),
  'CA-18: A2 is unchanged'
);
reset role;
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in ('public.get_news_status()'::regprocedure, 'public.get_news()'::regprocedure,
                     'public.mark_news_opened()'::regprocedure, 'public.mark_news_sheet_shown(uuid)'::regprocedure)
       and (p.proargnames && array['p_user_id', 'user_id', 'last_opened_at', 'sheet_shown_at']) $$,
  'CA-18: no function of the Novità takes an account or returns the state of a person'
);

-- ---------------------------------------------------------------------------
-- CA-19: no notification
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from public.notifications),
  (select n from notifications_before),
  'CA-19: no new row in notifications'
);

-- ---------------------------------------------------------------------------
-- CA-6: anon and the API roles
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.state_of($$ select 1 from public.app_releases $$), '42501', 'CA-6: anon cannot read app_releases');
select is(pg_temp.state_of($$ select 1 from public.app_release_highlights $$), '42501', 'CA-6: anon cannot read app_release_highlights');
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, 'select public.get_news_status()'), (2, 'select public.get_news()'), (3, 'select public.mark_news_opened()'),
     (4, $q$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000a2') $q$)
   ) as x (n, sql)),
  array['42501', '42501', '42501', '42501'],
  'CA-6: anon cannot call the functions of the Novità'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ insert into public.app_releases (published_at, kind, title, body, headline) values (now(), 'small', 'T', 'B', 'H') $q$),
     (2, $q$ update public.app_releases set title = 'X' where true $q$),
     (3, $q$ delete from public.app_releases where true $q$),
     (4, $q$ insert into public.app_release_highlights (release_id, position, icon, title, line) values ('51601400-0000-4000-8000-0000000000a2', 3, 'sun', 'T', 'L') $q$),
     (5, $q$ update public.app_release_highlights set title = 'X' where true $q$),
     (6, $q$ delete from public.app_release_highlights where true $q$),
     (7, $q$ insert into public.user_news_states (user_id) values ('51601000-0000-4000-8000-0000000000a1') $q$),
     (8, $q$ update public.user_news_states set last_opened_at = null where true $q$),
     (9, $q$ delete from public.user_news_states where true $q$),
     (10, $q$ select 1 from public.user_news_states $q$)
   ) as x (n, sql)),
  array['42501', '42501', '42501', '42501', '42501', '42501', '42501', '42501', '42501', '42501'],
  'CA-6: authenticated cannot write releases, rows and states, nor read the states'
);

-- CA-6 (updated in #516, review of PR #746): the administrative key prepares and removes the
-- data of the tests of B5, as on every other table of public.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  pg_temp.state_at_commit($$
    with r as (
      insert into public.app_releases (id, published_at, kind, title, body, headline, proposal_id)
      values ('51601400-0000-4000-8000-0000000000e9', now() - interval '600 days', 'major', 'Di prova', 'Testo.', 'Di prova',
              '51601300-0000-4000-8000-0000000000b1')
      returning id
    )
    insert into public.app_release_highlights (release_id, position, icon, title, line, proposal_id, credit_topic)
    select r.id, p, 'sun', 'Riga ' || p, 'Linea.', case when p = 1 then '51601300-0000-4000-8000-0000000000b1'::uuid end,
           case when p = 1 then 'la spesa' end
    from r, generate_series(1, 2) p $$),
  'ok',
  'CA-6: service_role creates a major release with its rows (the check at the end of the transaction passes)'
);
select is(
  (select row(r.proposal_id, (select count(*)::integer from public.app_release_highlights h where h.release_id = r.id))
   from public.app_releases r where r.id = '51601400-0000-4000-8000-0000000000e9'),
  row('51601300-0000-4000-8000-0000000000b1'::uuid, 2),
  'CA-6: service_role reads it back, proposal_id included'
);
select is(
  pg_temp.state_of($$ select public.get_news() $$),
  '42501',
  'service_role cannot call the functions of the app (they need the session of the user)'
);
select is(
  pg_temp.state_at_commit($$ delete from public.app_releases where id = '51601400-0000-4000-8000-0000000000e9' $$),
  'ok',
  'CA-6: service_role deletes what it created'
);
select is(
  (select count(*)::integer from public.app_release_highlights h where h.release_id = '51601400-0000-4000-8000-0000000000e9'),
  0,
  'CA-6: the rows go with the release'
);
reset role;
select ok(
  not has_table_privilege('anon', 'public.app_releases', 'insert')
  and not has_table_privilege('authenticated', 'public.app_releases', 'insert')
  and not has_table_privilege('anon', 'public.user_news_states', 'insert')
  and not has_table_privilege('authenticated', 'public.user_news_states', 'insert')
  and has_table_privilege('service_role', 'public.user_news_states', 'insert'),
  'CA-6: no write privilege for anon and authenticated; service_role keeps the ones of public'
);

-- Only POST.
set local role authenticated;
set local request.jwt.claims to '{"sub":"51601000-0000-4000-8000-0000000000a1","role":"authenticated"}';
set local request.method to 'GET';
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, 'select public.get_news_status()'), (2, 'select public.get_news()'), (3, 'select public.mark_news_opened()'),
     (4, $q$ select public.mark_news_sheet_shown('51601400-0000-4000-8000-0000000000a2') $q$)
   ) as x (n, sql)),
  array['P0001', 'P0001', 'P0001', 'P0001'],
  'every function of the Novità refuses a method other than POST'
);
reset request.method;
reset role;

-- The deletion of a release: the rows go, the state keeps the account.
delete from public.app_releases where id = '51601400-0000-4000-8000-0000000000a2';
select is(
  (select row(count(*)::integer, bool_and(s.last_sheet_release_id is null))
   from public.user_news_states s where s.user_id = '51601000-0000-4000-8000-0000000000a2'),
  row(1, true),
  'a deleted release leaves the state of the person with no sheet'
);
select is(
  (select count(*)::integer from public.app_release_highlights h where h.release_id = '51601400-0000-4000-8000-0000000000a2'),
  0,
  'the rows of a deleted release go with it'
);

-- Catalog: the shape of the functions of the Novità.
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""']
                   and not has_function_privilege('anon', p.oid, 'execute')
                   and has_function_privilege('authenticated', p.oid, 'execute'))
   from pg_proc p
   where p.oid in ('public.get_news_status()'::regprocedure, 'public.get_news()'::regprocedure,
                   'public.mark_news_opened()'::regprocedure, 'public.mark_news_sheet_shown(uuid)'::regprocedure)),
  'CA-52: the functions of the Novità are security definer with an empty search_path, for authenticated only'
);
select ok(
  (select bool_and(strpos(p.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') > 0)
   from pg_proc p
   where p.oid in ('public.mark_news_opened()'::regprocedure, 'public.mark_news_sheet_shown(uuid)'::regprocedure)),
  'CA-52: the functions of the Novità that write raise the errors of class 23 without detail'
);

select * from finish();
rollback;
