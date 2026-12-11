-- DB-7 «Proposte» (issue #516): CA-20 … CA-42, CA-52.
-- Created here, as database owner, before any session (users 51602000-…):
--   Nest A «Casa Prova A»: A1 «Anna» (administrator), A2 «Aldo»;
--   Nest B «Casa Prova B»: B1 «Bea»;
--   U0: an account without a household; V1 … V9: accounts that only vote.
-- Proposals: P1 new of A2 (5 votes), P2 reviewing of A1 with the name on (9 votes), P3
-- planned of A2 (2 votes), P4 released of A2, P5 not_now published of A2 with a note, P6
-- received of A2, P7 released of A1 with the name on.
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(85);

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

create temp table saved (name text primary key, id uuid);
grant select, insert on saved to authenticated;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('51602000-0000-4000-8000-0000000000' || u.n)::uuid,
       'authenticated', 'authenticated', 'prop-' || u.n || '@example.com', '{}'::jsonb, now() - interval '90 days', now()
from (values ('a1'), ('a2'), ('b1'), ('f0'), ('01'), ('02'), ('03'), ('04'), ('05'), ('06'), ('07'), ('08'), ('09')) as u (n);

insert into public.households (id, name, household_type)
values
  ('51602100-0000-4000-8000-00000000000a', 'Casa Prova A', 'family_with_children'),
  ('51602100-0000-4000-8000-00000000000b', 'Casa Prova B', 'family_with_children');

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values
  ('51602200-0000-4000-8000-0000000000a1', '51602100-0000-4000-8000-00000000000a', 'adult', 'Anna', 'pomodoro',
   '51602000-0000-4000-8000-0000000000a1', true, now() - interval '90 days', now() - interval '90 days'),
  ('51602200-0000-4000-8000-0000000000a2', '51602100-0000-4000-8000-00000000000a', 'adult', 'Aldo', 'glicine',
   '51602000-0000-4000-8000-0000000000a2', false, now() - interval '89 days', now() - interval '90 days'),
  ('51602200-0000-4000-8000-0000000000b1', '51602100-0000-4000-8000-00000000000b', 'adult', 'Bea', 'pomodoro',
   '51602000-0000-4000-8000-0000000000b1', true, now() - interval '88 days', now() - interval '88 days');

insert into public.feature_proposals (
  id, author_user_id, title, body, status, published_at, released_at, planned_month, thank_by_name, created_at
)
values
  ('51602300-0000-4000-8000-000000000001', '51602000-0000-4000-8000-0000000000a2', 'Menu della settimana', 'Con le ricette.',
   'new', now() - interval '5 days', null, null, false, now() - interval '9 days'),
  ('51602300-0000-4000-8000-000000000002', '51602000-0000-4000-8000-0000000000a1', 'Compiti della scuola', 'Una lista.',
   'reviewing', now() - interval '6 days', null, null, true, now() - interval '10 days'),
  ('51602300-0000-4000-8000-000000000003', '51602000-0000-4000-8000-0000000000a2', 'Tema scuro', '',
   'planned', now() - interval '7 days', null, date '2027-03-01', false, now() - interval '11 days'),
  ('51602300-0000-4000-8000-000000000004', '51602000-0000-4000-8000-0000000000a2', 'Spesa per negozio', '',
   'released', now() - interval '30 days', now() - interval '2 days', null, false, now() - interval '40 days'),
  ('51602300-0000-4000-8000-000000000005', '51602000-0000-4000-8000-0000000000a2', 'Chat di famiglia', '',
   'not_now', now() - interval '20 days', null, null, false, now() - interval '25 days'),
  ('51602300-0000-4000-8000-000000000006', '51602000-0000-4000-8000-0000000000a2', 'Diario del bambino', '',
   'received', null, null, null, false, now() - interval '1 day'),
  ('51602300-0000-4000-8000-000000000007', '51602000-0000-4000-8000-0000000000a1', 'Liste da riusare', '',
   'released', now() - interval '50 days', now() - interval '3 days', null, true, now() - interval '60 days');
update public.feature_proposals
set thank_by_name_changed_at = now() - interval '10 days'
where id in ('51602300-0000-4000-8000-000000000002', '51602300-0000-4000-8000-000000000007');

insert into public.feature_proposal_votes (proposal_id, user_id)
select '51602300-0000-4000-8000-000000000001'::uuid, ('51602000-0000-4000-8000-0000000000' || v)::uuid
from unnest(array['01', '02', '03', '04', '05']) v
union all
select '51602300-0000-4000-8000-000000000002'::uuid, ('51602000-0000-4000-8000-0000000000' || v)::uuid
from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09']) v
union all
select '51602300-0000-4000-8000-000000000003'::uuid, ('51602000-0000-4000-8000-0000000000' || v)::uuid
from unnest(array['01', '02']) v;

insert into public.feature_proposal_steps (proposal_id, status, happened_on, team_note)
values
  ('51602300-0000-4000-8000-000000000005', 'received', current_date - 25, null),
  ('51602300-0000-4000-8000-000000000005', 'not_now', current_date - 20, 'Per ora no: ne riparliamo in primavera.');

-- ---------------------------------------------------------------------------
-- CA-20, CA-21, CA-22: A1 sends a proposal
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a1","role":"authenticated"}';

insert into saved
select 'r1', public.submit_proposal('  Spesa per negozio  ', '', false, '51602900-0000-4000-8000-000000000001');

reset role;
select is(
  (select row(p.title, p.status, p.thank_by_name, p.published_at, p.body)
   from public.feature_proposals p where p.id = (select id from saved where name = 'r1')),
  row('Spesa per negozio'::text, 'received'::public.proposal_status, false, null::timestamptz, ''::text),
  'CA-20: a received proposal with the trimmed title, the name off, not published'
);
select is(
  (select array_agg(v.user_id) from public.feature_proposal_votes v where v.proposal_id = (select id from saved where name = 'r1')),
  array['51602000-0000-4000-8000-0000000000a1']::uuid[],
  'CA-20: with the vote of A1'
);
select is(
  (select array_agg(row(s.status, s.happened_on)::text) from public.feature_proposal_steps s
   where s.proposal_id = (select id from saved where name = 'r1')),
  array[row('received'::public.proposal_status, (now() at time zone 'Europe/Rome')::date)::text],
  'CA-20: and the step received of today in Europe/Rome'
);

set local role authenticated;
select is(
  public.submit_proposal('Altro titolo', 'Altro testo', true, '51602900-0000-4000-8000-000000000001'),
  (select id from saved where name = 'r1'),
  'CA-21: the same request again (other texts) gives the same id'
);
select is(
  pg_temp.state_of($$ select public.submit_proposal(null, 'x', false, '51602900-0000-4000-8000-000000000001') $$),
  'ok',
  'CA-21: the retry comes before every other check'
);
reset role;
select is(
  (select row(count(*)::integer, min(p.title)) from public.feature_proposals p
   where p.author_user_id = '51602000-0000-4000-8000-0000000000a1' and p.status = 'received'),
  row(1, 'Spesa per negozio'::text),
  'CA-21: A1 still has one proposal, unchanged'
);

set local role authenticated;
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ select public.submit_proposal('', '', false, '51602900-0000-4000-8000-0000000000e1') $q$),
     (2, $q$ select public.submit_proposal('    ', '', false, '51602900-0000-4000-8000-0000000000e2') $q$),
     (3, $q$ select public.submit_proposal(repeat('t', 81), '', false, '51602900-0000-4000-8000-0000000000e3') $q$),
     (4, $q$ select public.submit_proposal('Titolo', repeat('b', 501), false, '51602900-0000-4000-8000-0000000000e4') $q$),
     (5, $q$ select public.submit_proposal(' ' || repeat('t', 81) || ' ', '', false, '51602900-0000-4000-8000-0000000000e5') $q$),
     (6, $q$ select public.submit_proposal('Titolo', '', false, null) $q$),
     (7, $q$ select public.submit_proposal(null, '', false, '51602900-0000-4000-8000-0000000000e6') $q$),
     (8, $q$ select public.submit_proposal('Titolo', '', null, '51602900-0000-4000-8000-0000000000e7') $q$)
   ) as x (n, sql)),
  array['22023', '22023', '22023', '22023', '22023', '22004', '22004', '22004'],
  'CA-22: empty, blank, 81 characters, 501 of description: 22023; a null request, title or choice: 22004'
);
reset role;
select is(
  (select count(*)::integer from public.feature_proposals p where p.author_user_id = '51602000-0000-4000-8000-0000000000a1'),
  3,
  'CA-22: no new row (A1 has P2, P7 and the one of CA-20)'
);

-- ---------------------------------------------------------------------------
-- CA-23, CA-24, CA-25: at most 5 received
-- ---------------------------------------------------------------------------
set local role authenticated;
insert into saved
select 'r' || n, public.submit_proposal(
  case when n = 2 then repeat('t', 80) else 'Proposta ' || n end,
  case when n = 2 then repeat('b', 500) else null end,
  n = 3,
  ('51602900-0000-4000-8000-00000000000' || n)::uuid
)
from generate_series(2, 5) n;
reset role;
select is(
  (select row(count(*)::integer, bool_or(char_length(p.title) = 80 and char_length(p.body) = 500))
   from public.feature_proposals p
   where p.author_user_id = '51602000-0000-4000-8000-0000000000a1' and p.status = 'received'),
  row(5, true),
  'CA-22, CA-23: 5 received proposals, one with 80 and 500 characters'
);
select is(
  (select row(p.thank_by_name, p.thank_by_name_changed_at = now()) from public.feature_proposals p
   where p.id = (select id from saved where name = 'r3')),
  row(true, true),
  'the name chosen when sending: thank_by_name_changed_at = now()'
);

set local role authenticated;
select is(
  pg_temp.state_of($$ select public.submit_proposal('La sesta', '', false, '51602900-0000-4000-8000-000000000006') $$),
  'FN015',
  'CA-23: a sixth received proposal: FN015'
);
select is(
  public.submit_proposal('Ancora la terza', '', false, '51602900-0000-4000-8000-000000000003'),
  (select id from saved where name = 'r3'),
  'CA-24: with 5 received, the same request again gives its id without FN015'
);
select ok(
  exists (
    select 1
    from pg_locks l
    where l.locktype = 'advisory'
      and l.pid = pg_backend_pid()
      and l.objsubid = 1
      and ((l.classid::bigint << 32) | l.objid::bigint)
          = hashtextextended('feature_proposals:51602000-0000-4000-8000-0000000000a1', 0)
  ),
  'CA-25: submit_proposal() holds the lock of the account until the end of the transaction'
);
select ok(
  (select p.prosrc ~ 'pg_advisory_xact_lock\(hashtextextended\(''feature_proposals:'' \|\| v_uid::text, 0\)\).*count\(\*\)'
   from pg_proc p where p.oid = 'public.submit_proposal(text, text, boolean, uuid)'::regprocedure),
  'CA-25: the received proposals are counted after the lock of the account'
);
reset role;
select is(
  (select count(*)::integer from public.feature_proposals p
   where p.author_user_id = '51602000-0000-4000-8000-0000000000a1' and p.status = 'received'),
  5,
  'CA-23: still 5'
);
update public.feature_proposals set status = 'new' where id = (select id from saved where name = 'r5');
set local role authenticated;
select is(
  pg_temp.state_of($$ select public.submit_proposal('La sesta', '', false, '51602900-0000-4000-8000-000000000006') $$),
  'ok',
  'CA-23: with one of the 5 read by the team, the sixth is sent'
);

-- ---------------------------------------------------------------------------
-- CA-26: an account without a household
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000f0","role":"authenticated"}';
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ select public.submit_proposal('Titolo', '', false, '51602900-0000-4000-8000-0000000000f1') $q$),
     (2, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) $q$),
     (3, $q$ select public.list_proposals('top') $q$),
     (4, $q$ select public.set_preview_group(true) $q$),
     (5, $q$ select public.get_proposal('51602300-0000-4000-8000-000000000001') $q$),
     (6, $q$ select public.list_my_proposals() $q$),
     (7, $q$ select public.get_preview_group() $q$),
     (8, $q$ select public.list_active_preview_features() $q$),
     (9, $q$ select public.answer_preview('x', 'ok') $q$)
   ) as x (n, sql)),
  array['42501', '42501', '42501', '42501', '42501', '42501', '42501', '42501', '42501'],
  'CA-26: U0 gets 42501 from the functions of the proposals and of the preview'
);

-- ---------------------------------------------------------------------------
-- CA-27, CA-28, CA-29: votes
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select row(v.vote_count, v.voted_by_me) from public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) v),
  row(6, true),
  'CA-27: A1 votes P1: 6'
);
select is(
  (select row(v.vote_count, v.voted_by_me) from public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) v),
  row(6, true),
  'CA-27: twice: still 6'
);
select is(
  (select row(v.vote_count, v.voted_by_me) from public.set_proposal_vote('51602300-0000-4000-8000-000000000001', false) v),
  row(5, false),
  'CA-27: with false: 5'
);
select is(
  (select row(v.vote_count, v.voted_by_me) from public.set_proposal_vote('51602300-0000-4000-8000-000000000001', false) v),
  row(5, false),
  'CA-27: false twice: still 5'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000004', true) $q$),
     (2, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000005', true) $q$),
     (3, format('select public.set_proposal_vote(%L, false)', (select id from saved where name = 'r1')))
   ) as x (n, sql)),
  array['55000', '55000', '55000'],
  'CA-28: a vote on released, not_now or on the own received proposal: 55000'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000006', true) $q$),
     (2, $q$ select public.set_proposal_thanks('51602300-0000-4000-8000-000000000006', true) $q$),
     (3, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-00000000dead', true) $q$),
     (4, $q$ select public.set_proposal_thanks('51602300-0000-4000-8000-00000000dead', true) $q$),
     (5, $q$ select public.set_proposal_thanks('51602300-0000-4000-8000-000000000001', true) $q$),
     (6, $q$ select public.set_proposal_vote(null, true) $q$),
     (7, $q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000001', null) $q$),
     (8, $q$ select public.set_proposal_thanks('51602300-0000-4000-8000-000000000002', null) $q$)
   ) as x (n, sql)),
  array['P0002', 'P0002', 'P0002', 'P0002', 'P0002', '22004', '22004', '22004'],
  'CA-29: the received proposal of A2, a missing one, the name of a proposal of another: P0002; null: 22004'
);
reset role;
select is(
  (select array_agg(row(v.proposal_id, (select count(*) from public.feature_proposal_votes x where x.proposal_id = v.proposal_id))::text order by v.proposal_id)
   from (values ('51602300-0000-4000-8000-000000000004'::uuid), ('51602300-0000-4000-8000-000000000005'::uuid),
                ('51602300-0000-4000-8000-000000000006'::uuid)) as v (proposal_id)),
  array['(51602300-0000-4000-8000-000000000004,0)', '(51602300-0000-4000-8000-000000000005,0)',
        '(51602300-0000-4000-8000-000000000006,0)'],
  'CA-28, CA-29: no vote was written'
);
select is(
  (select p.thank_by_name from public.feature_proposals p where p.id = '51602300-0000-4000-8000-000000000006'),
  false,
  'CA-29: the name of the proposal of A2 is unchanged'
);

-- ---------------------------------------------------------------------------
-- CA-30: the filters
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select array_agg(l.id) from public.list_proposals('top') l where l.id::text like '51602300%'),
  array['51602300-0000-4000-8000-000000000002', '51602300-0000-4000-8000-000000000001',
        '51602300-0000-4000-8000-000000000003']::uuid[],
  'CA-30: top gives P2, P1, P3'
);
select is(
  (select array_agg(row(l.vote_count, l.voted_by_me)::text) from public.list_proposals('top') l where l.id::text like '51602300%'),
  array['(9,f)', '(5,f)', '(2,f)'],
  'CA-30: with the votes'
);
select is(
  (select array_agg(l.id) from public.list_proposals('new') l where l.id::text like '51602300%'),
  array['51602300-0000-4000-8000-000000000001']::uuid[],
  'CA-30: new gives P1'
);
select is(
  (select array_agg(row(l.id, l.planned_month)::text) from public.list_proposals('in_progress') l where l.id::text like '51602300%'),
  array['(51602300-0000-4000-8000-000000000003,2027-03-01)'],
  'CA-30: in_progress gives P3 with its month'
);
select is(
  (select array_agg(l.id) from public.list_proposals('done') l where l.id::text like '51602300%'),
  array['51602300-0000-4000-8000-000000000004', '51602300-0000-4000-8000-000000000007']::uuid[],
  'CA-30: done gives the released ones (P4, then P7), from the latest release'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values (1, $q$ select public.list_proposals('x') $q$), (2, $q$ select public.list_proposals(null) $q$)) as x (n, sql)),
  array['22023', '22004'],
  'CA-30: an unknown filter: 22023; null: 22004'
);
select is(
  (select count(*)::integer
   from unnest(array['top', 'new', 'in_progress', 'done']) f, public.list_proposals(f) l
   where l.id in ('51602300-0000-4000-8000-000000000005', '51602300-0000-4000-8000-000000000006')),
  0,
  'CA-30: P5 (not_now) and P6 (received) are in no filter'
);

-- ---------------------------------------------------------------------------
-- CA-33, CA-34, CA-35: what another person receives
-- ---------------------------------------------------------------------------
select is(
  (select row(g.status, g.is_mine, g.is_published, g.thank_by_name, jsonb_array_length(g.steps), g.steps -> 1 ->> 'team_note')
   from public.get_proposal('51602300-0000-4000-8000-000000000005') g),
  row('not_now'::public.proposal_status, false, true, null::boolean, 2, 'Per ora no: ne riparliamo in primavera.'::text),
  'CA-33: B1 reads P5 with status, steps and note, is_mine false, thank_by_name null'
);
select is(
  (select count(*)::integer
   from (
     select l::text as t from public.list_proposals('top') l
     union all select g::text from public.get_proposal('51602300-0000-4000-8000-000000000002') g
     union all select v::text from public.set_proposal_vote('51602300-0000-4000-8000-000000000002', true) v
   ) x
   where x.t ~ '(51602000|51602200|51602100|Anna|prop-a1)'),
  0,
  'CA-34: B1 receives no account, member, household, name or email of A1'
);
select is(
  (select g.thank_by_name from public.get_proposal('51602300-0000-4000-8000-000000000002') g),
  null::boolean,
  'CA-34: B1 does not receive the flag of the name of A1'
);
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select count(*)::integer
   from (
     select l::text as t from public.list_proposals('top') l
     union all select g::text from public.get_proposal('51602300-0000-4000-8000-000000000002') g
     union all select v::text from public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) v
   ) x
   where x.t ~ '(51602000|51602200|51602100|Anna|prop-a1)'),
  0,
  'CA-34: neither does A2, of the same household'
);
select is(
  (select row(g.is_mine, g.thank_by_name) from public.get_proposal('51602300-0000-4000-8000-000000000002') g),
  row(false, null::boolean),
  'CA-34: A2 does not receive the flag of A1 either'
);
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select row(g.vote_count, g.voted_by_me) from public.get_proposal('51602300-0000-4000-8000-000000000001') g),
  row(6, false),
  'CA-35: B1 reads the count of P1 (voted by A2) and his own vote, false'
);
reset role;
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('get_news_status', 'get_news', 'mark_news_opened', 'mark_news_sheet_shown', 'list_proposals',
                         'list_my_proposals', 'get_proposal', 'submit_proposal', 'set_proposal_vote',
                         'set_proposal_thanks', 'get_my_proposals_export', 'get_preview_group', 'set_preview_group',
                         'list_active_preview_features', 'answer_preview')
       and p.proargnames && array['user_id', 'author_user_id', 'member_id', 'household_id', 'voters', 'voter_ids',
                                  'proposal_id', 'email', 'enabled_by_member_id'] $$,
  'CA-35: no function of DB-7 returns voters, accounts, members, households or proposal_id'
);

-- ---------------------------------------------------------------------------
-- CA-36: the own proposals
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(m.id order by o) from public.list_my_proposals() with ordinality as m (id, title, area, status, planned_month, created_at, released_at, is_published, thank_by_name, vote_count, voted_by_me, o)
   where m.id in ('51602300-0000-4000-8000-000000000002', '51602300-0000-4000-8000-000000000007')),
  array['51602300-0000-4000-8000-000000000002', '51602300-0000-4000-8000-000000000007']::uuid[],
  'CA-36: from the newest (P2 sent 10 days ago before P7 sent 60 days ago)'
);
select is(
  (select row(count(*)::integer, bool_and(m.created_at >= now() - interval '60 days'),
              count(*) filter (where not m.is_published)::integer,
              count(*) filter (where m.thank_by_name)::integer)
   from public.list_my_proposals() m),
  row(8, true, 5, 3),
  'CA-36: only the 8 proposals of A1, with is_published and thank_by_name'
);
select is(
  (select array_agg(m.created_at order by o) = array_agg(m.created_at order by m.created_at desc)
   from public.list_my_proposals() with ordinality as m (id, title, area, status, planned_month, created_at, released_at, is_published, thank_by_name, vote_count, voted_by_me, o)),
  true,
  'CA-36: ordered by created_at desc'
);

-- ---------------------------------------------------------------------------
-- CA-32: received → not_now, never published
-- ---------------------------------------------------------------------------
reset role;
update public.feature_proposals set status = 'not_now' where id = (select id from saved where name = 'r1');
update public.feature_proposal_steps set team_note = 'Esiste già nelle liste.'
where proposal_id = (select id from saved where name = 'r1') and status = 'not_now';
select is(
  (select row(p.status, p.published_at) from public.feature_proposals p where p.id = (select id from saved where name = 'r1')),
  row('not_now'::public.proposal_status, null::timestamptz),
  'CA-32, CA-39: from received to not_now the proposal is not published'
);
select is(
  (select array_agg(s.status order by s.created_at, s.status) from public.feature_proposal_steps s
   where s.proposal_id = (select id from saved where name = 'r1')),
  array['received', 'not_now']::public.proposal_status[],
  'CA-39: with the step not_now'
);
set local role authenticated;
select is(
  (select count(*)::integer from public.get_proposal((select id from saved where name = 'r1'))),
  1,
  'CA-32: A1 receives it from get_proposal'
);
select is(
  (select row(g.is_published, g.is_mine, g.thank_by_name,
              (select s ->> 'team_note' from jsonb_array_elements(g.steps) s where s ->> 'status' = 'not_now'))
   from public.get_proposal((select id from saved where name = 'r1')) g),
  row(false, true, false, 'Esiste già nelle liste.'::text),
  'CA-32: with is_published false, the steps and the note'
);
select is(
  (select m.is_published from public.list_my_proposals() m where m.id = (select id from saved where name = 'r1')),
  false,
  'CA-32: and in list_my_proposals() as not published'
);
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select count(*)::integer from public.get_proposal((select id from saved where name = 'r1')))
  + (select count(*)::integer from unnest(array['top', 'new', 'in_progress', 'done']) f, public.list_proposals(f) l
     where l.id = (select id from saved where name = 'r1')),
  0,
  'CA-32: A2 does not receive it'
);
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select count(*)::integer from public.get_proposal((select id from saved where name = 'r1')))
  + (select count(*)::integer from unnest(array['top', 'new', 'in_progress', 'done']) f, public.list_proposals(f) l
     where l.id = (select id from saved where name = 'r1')),
  0,
  'CA-32: B1 does not receive it'
);
select is(
  (select count(*)::integer from public.get_proposal('51602300-0000-4000-8000-000000000006')),
  0,
  'a received proposal of A2 is not visible to B1'
);
select is(
  (select count(*)::integer from public.get_proposal('51602300-0000-4000-8000-00000000dead')),
  0,
  'a missing proposal gives zero rows, like a hidden one'
);

-- ---------------------------------------------------------------------------
-- CA-37: no direct privilege
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(distinct pg_temp.state_of(format(x.sql, t)))
   from unnest(array['feature_proposals', 'feature_proposal_votes', 'feature_proposal_steps', 'household_preview_groups',
                     'preview_features', 'preview_feedback', 'user_news_states']) t,
        (values ('select 1 from public.%I'), ('insert into public.%I default values'),
                ('update public.%I set created_at = now() where true'), ('delete from public.%I where true')) as x (sql)),
  array['42501'],
  'CA-37: select, insert, update and delete of authenticated on the 7 tables: 42501'
);
select is(
  pg_temp.state_of($$ insert into public.feature_proposal_votes (proposal_id, user_id)
                      values ('51602300-0000-4000-8000-000000000003', '51602000-0000-4000-8000-0000000000a1') $$),
  '42501',
  'CA-37: a direct vote: 42501'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  (select array_agg(distinct pg_temp.state_of(format(x.sql, t)))
   from unnest(array['feature_proposals', 'feature_proposal_votes', 'feature_proposal_steps', 'household_preview_groups',
                     'preview_features', 'preview_feedback', 'user_news_states']) t,
        (values ('select 1 from public.%I'), ('insert into public.%I default values'),
                ('update public.%I set created_at = now() where true'), ('delete from public.%I where true')) as x (sql)),
  array['42501'],
  'anon: 42501 on the 7 tables'
);
select is(
  (select array_agg(distinct pg_temp.state_of(x.sql))
   from (values ($q$ select public.list_proposals('top') $q$), ('select public.list_my_proposals()'),
                ($q$ select public.get_proposal('51602300-0000-4000-8000-000000000001') $q$),
                ($q$ select public.submit_proposal('T', '', false, '51602900-0000-4000-8000-0000000000aa') $q$),
                ($q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) $q$),
                ($q$ select public.set_proposal_thanks('51602300-0000-4000-8000-000000000002', false) $q$),
                ('select public.get_my_proposals_export()')) as x (sql)),
  array['42501'],
  'anon: 42501 from every function of the proposals'
);
-- The administrative key (review of PR #746, CA-6 updated in #516): it prepares the data of
-- the tests of B6, its changes of status go through the trigger, it removes what it created.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ insert into public.feature_proposals (id, author_user_id, title, body)
             values ('51602300-0000-4000-8000-0000000000e9', '51602000-0000-4000-8000-0000000000a2', 'Di prova', 'Testo di prova') $q$),
     (2, $q$ insert into public.feature_proposal_votes (proposal_id, user_id)
             values ('51602300-0000-4000-8000-0000000000e9', '51602000-0000-4000-8000-0000000000b1') $q$),
     (3, $q$ insert into public.preview_features (id, key, name, ends_on)
             values ('51602500-0000-4000-8000-0000000000e9', 'prova-chiave', 'Prova', current_date + 7) $q$),
     (4, $q$ update public.feature_proposals set status = 'new' where id = '51602300-0000-4000-8000-0000000000e9' $q$)
   ) as x (n, sql)),
  array['ok', 'ok', 'ok', 'ok'],
  'service_role creates a proposal, a vote and a feature in preview, and moves the proposal to new'
);
select is(
  (select row(p.status, p.published_at = now(), p.released_at,
              (select array_agg(s.status) from public.feature_proposal_steps s where s.proposal_id = p.id))
   from public.feature_proposals p where p.id = '51602300-0000-4000-8000-0000000000e9'),
  row('new'::public.proposal_status, true, null::timestamptz, array['new']::public.proposal_status[]),
  'the change of status by service_role fires the trigger: published now, a step new'
);
select lives_ok(
  $$ update public.feature_proposals set status = 'released' where id = '51602300-0000-4000-8000-0000000000e9' $$,
  'service_role moves it to released'
);
select is(
  (select row(p.released_at = now(),
              (select array_agg(s.status order by s.status) from public.feature_proposal_steps s where s.proposal_id = p.id))
   from public.feature_proposals p where p.id = '51602300-0000-4000-8000-0000000000e9'),
  row(true, array['new', 'released']::public.proposal_status[]),
  'the trigger sets released_at and writes the step released'
);
select is(
  pg_temp.state_of($$ select public.list_proposals('top') $$),
  '42501',
  'service_role cannot call the functions of the app (they need the session of the user)'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ delete from public.feature_proposals where id = '51602300-0000-4000-8000-0000000000e9' $q$),
     (2, $q$ delete from public.preview_features where id = '51602500-0000-4000-8000-0000000000e9' $q$)
   ) as x (n, sql)),
  array['ok', 'ok'],
  'service_role deletes what it created'
);
select is(
  (select count(*)::integer from public.feature_proposals p where p.id = '51602300-0000-4000-8000-0000000000e9')
  + (select count(*)::integer from public.feature_proposal_steps s where s.proposal_id = '51602300-0000-4000-8000-0000000000e9')
  + (select count(*)::integer from public.feature_proposal_votes v where v.proposal_id = '51602300-0000-4000-8000-0000000000e9')
  + (select count(*)::integer from public.preview_features f where f.id = '51602500-0000-4000-8000-0000000000e9'),
  0,
  'nothing of it is left (steps and votes go with the proposal)'
);
reset role;
select ok(
  (select bool_and(not has_table_privilege('anon', ('public.' || t)::regclass, x.p)
                   and not has_table_privilege('authenticated', ('public.' || t)::regclass, x.p)
                   and has_table_privilege('service_role', ('public.' || t)::regclass, x.p))
   from unnest(array['app_releases', 'app_release_highlights', 'user_news_states', 'feature_proposals',
                     'feature_proposal_votes', 'feature_proposal_steps', 'household_preview_groups',
                     'preview_features', 'preview_feedback']) t,
        (values ('insert'), ('update'), ('delete')) as x (p)),
  'the 9 tables: no write privilege for anon and authenticated; service_role keeps the ones of public'
);

-- ---------------------------------------------------------------------------
-- CA-38, CA-40, CA-41: the team
-- ---------------------------------------------------------------------------
insert into public.feature_proposals (id, author_user_id, title, status)
values ('51602300-0000-4000-8000-000000000008', '51602000-0000-4000-8000-0000000000a2', 'Album', 'received');
update public.feature_proposals set status = 'reviewing' where id = '51602300-0000-4000-8000-000000000008';
select is(
  (select row(p.published_at = now(), p.released_at, p.updated_at = now()) from public.feature_proposals p
   where p.id = '51602300-0000-4000-8000-000000000008'),
  row(true, null::timestamptz, true),
  'CA-38: received → reviewing: published now'
);
update public.feature_proposals set status = 'released' where id = '51602300-0000-4000-8000-000000000008';
select is(
  (select row(p.published_at = now(), p.released_at = now()) from public.feature_proposals p
   where p.id = '51602300-0000-4000-8000-000000000008'),
  row(true, true),
  'CA-38: → released: released_at now'
);
select is(
  (select array_agg(row(s.status, s.happened_on)::text order by s.status)
   from public.feature_proposal_steps s where s.proposal_id = '51602300-0000-4000-8000-000000000008'),
  array[row('reviewing'::public.proposal_status, (now() at time zone 'Europe/Rome')::date)::text,
        row('released'::public.proposal_status, (now() at time zone 'Europe/Rome')::date)::text],
  'CA-38: a step reviewing and a step released of today in Europe/Rome'
);
update public.feature_proposals set title = 'Album di famiglia' where id = '51602300-0000-4000-8000-000000000008';
select is(
  (select count(*)::integer from public.feature_proposal_steps s where s.proposal_id = '51602300-0000-4000-8000-000000000008'),
  2,
  'a change without a new status writes no step'
);

select is(
  pg_temp.state_of($$ update public.feature_proposals set published_at = now() where id = '51602300-0000-4000-8000-000000000006' $$),
  '23514',
  'CA-41: received with published_at: 23514'
);
select is(
  pg_temp.state_of($$ insert into public.feature_proposals (author_user_id, title, status)
                      values ('51602000-0000-4000-8000-0000000000a2', 'T', 'released') $$),
  '23514',
  'CA-41: released without released_at: 23514'
);
select is(
  (select array_agg(pg_temp.state_of(x.sql) order by x.n)
   from (values
     (1, $q$ insert into public.feature_proposals (author_user_id, title) values ('51602000-0000-4000-8000-0000000000a2', repeat('t', 81)) $q$),
     (2, $q$ insert into public.feature_proposals (author_user_id, title, body) values ('51602000-0000-4000-8000-0000000000a2', 'T', repeat('b', 501)) $q$),
     (3, $q$ insert into public.feature_proposals (author_user_id, title, planned_month) values ('51602000-0000-4000-8000-0000000000a2', 'T', date '2027-03-02') $q$),
     (4, $q$ insert into public.feature_proposals (title) values ('T') $q$),
     (5, $q$ insert into public.feature_proposal_steps (proposal_id, status, happened_on, team_note) values ('51602300-0000-4000-8000-000000000006', 'new', current_date, repeat('n', 301)) $q$),
     (6, $q$ insert into public.feature_proposal_steps (proposal_id, status, happened_on, team_note) values ('51602300-0000-4000-8000-000000000006', 'new', current_date, repeat('n', 300)) $q$)
   ) as x (n, sql)),
  array['23514', '23514', '23514', '23514', '23514', 'ok'],
  'limits: title 81, body 501, a month not on day 1, no author unless released, a note of 301 (300 is saved)'
);

update public.feature_proposals set published_at = null where id = '51602300-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select count(*)::integer from public.get_proposal('51602300-0000-4000-8000-000000000001'))
  + (select count(*)::integer from unnest(array['top', 'new', 'in_progress', 'done']) f, public.list_proposals(f) l
     where l.id = '51602300-0000-4000-8000-000000000001'),
  0,
  'CA-40: a withdrawn proposal is gone for B1'
);
select is(
  pg_temp.state_of($$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000001', true) $$),
  'P0002',
  'CA-40: B1 cannot vote it'
);
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(g.is_mine, g.is_published) from public.get_proposal('51602300-0000-4000-8000-000000000001') g),
  row(true, false),
  'CA-40: the author still receives it, not published'
);

-- ---------------------------------------------------------------------------
-- CA-42: the name of a released proposal
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51602000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  public.set_proposal_thanks('51602300-0000-4000-8000-000000000007', false),
  false,
  'CA-42: A1 turns off the name of P7, released'
);
reset role;
select is(
  (select row(p.thank_by_name, p.thank_by_name_changed_at = now()) from public.feature_proposals p
   where p.id = '51602300-0000-4000-8000-000000000007'),
  row(false, true),
  'CA-42: the flag is off and the date of the change is now'
);
update public.feature_proposals set thank_by_name_changed_at = now() - interval '1 day'
where id = '51602300-0000-4000-8000-000000000007';
set local role authenticated;
select is(
  public.set_proposal_thanks('51602300-0000-4000-8000-000000000007', false),
  false,
  'CA-42: again'
);
reset role;
select is(
  (select row(p.thank_by_name, p.thank_by_name_changed_at = now() - interval '1 day') from public.feature_proposals p
   where p.id = '51602300-0000-4000-8000-000000000007'),
  row(false, true),
  'CA-42: the value stays and the date does not change'
);

-- ---------------------------------------------------------------------------
-- CA-31: at most 50 rows
-- ---------------------------------------------------------------------------
insert into public.feature_proposals (author_user_id, title, status, published_at)
select '51602000-0000-4000-8000-0000000000a2', 'Nuova ' || n, 'new', now() - make_interval(mins => n)
from generate_series(1, 51) n;
set local role authenticated;
select is(
  (select count(*)::integer from public.list_proposals('new')),
  50,
  'CA-31: 51 new proposals, 50 rows'
);
select is(
  (select array[(array_agg(l.title))[1], (array_agg(l.title))[2], (array_agg(l.title))[50]] from public.list_proposals('new') l),
  array['Proposta 5', 'Nuova 1', 'Nuova 49'],
  'CA-31: from the latest published (r5 of A1, published now), the oldest ones left out'
);

-- Only POST.
set local request.method to 'GET';
select is(
  (select array_agg(distinct pg_temp.state_of(x.sql))
   from (values ($q$ select public.list_proposals('top') $q$), ('select public.list_my_proposals()'),
                ($q$ select public.get_proposal('51602300-0000-4000-8000-000000000002') $q$),
                ($q$ select public.submit_proposal('T', '', false, '51602900-0000-4000-8000-0000000000bb') $q$),
                ($q$ select public.set_proposal_vote('51602300-0000-4000-8000-000000000002', true) $q$),
                ($q$ select public.set_proposal_thanks('51602300-0000-4000-8000-000000000002', false) $q$),
                ('select public.get_my_proposals_export()')) as x (sql)),
  array['P0001'],
  'every function of the proposals refuses a method other than POST'
);
reset request.method;
reset role;

-- ---------------------------------------------------------------------------
-- CA-52: the catalog
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('get_news_status', 'get_news', 'mark_news_opened', 'mark_news_sheet_shown', 'list_proposals',
                         'list_my_proposals', 'get_proposal', 'submit_proposal', 'set_proposal_vote',
                         'set_proposal_thanks', 'get_my_proposals_export', 'get_preview_group', 'set_preview_group',
                         'list_active_preview_features', 'answer_preview')
       and not (
         p.prosecdef
         and p.proconfig @> array['search_path=""']
         and not has_function_privilege('anon', p.oid, 'execute')
         and not has_function_privilege('service_role', p.oid, 'execute')
         and has_function_privilege('authenticated', p.oid, 'execute')
         and p.prosrc like '%current_setting(''request.method'', true)%'
       ) $$,
  'CA-52: the 15 functions of DB-7 are security definer, search_path empty, POST only, authenticated only'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('mark_news_opened', 'mark_news_sheet_shown', 'submit_proposal', 'set_proposal_vote',
                         'set_proposal_thanks', 'set_preview_group', 'answer_preview')
       and strpos(p.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') = 0 $$,
  'CA-52: the 7 functions that write raise the errors of class 23 without detail'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private'
       and p.proname in ('proposal_visible', 'proposal_credit', 'news_baseline', 'news_highlights',
                         'preview_active_features', 'app_releases_check_highlights', 'feature_proposals_before_update',
                         'news_caller', 'proposal_caller', 'preview_group_of')
       and (has_function_privilege('anon', p.oid, 'execute')
            or has_function_privilege('authenticated', p.oid, 'execute')
            or has_function_privilege('service_role', p.oid, 'execute')
            or not p.proconfig @> array['search_path=""']) $$,
  'the private functions of DB-7: nobody of the API, empty search_path'
);
-- One source for the visibility (LEZIONI): every function that reads proposals of other
-- people uses private.proposal_visible().
select is_empty(
  $$ select p.proname::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('list_proposals', 'get_proposal', 'set_proposal_vote', 'get_my_proposals_export')
       and strpos(p.prosrc, 'private.proposal_visible(') = 0 $$,
  'the visibility of a proposal has one source: private.proposal_visible()'
);
select is(
  (select array_agg(private.proposal_visible(x.id, x.uid)::text order by x.n)
   from (values
     (1, '51602300-0000-4000-8000-000000000006'::uuid, '51602000-0000-4000-8000-0000000000a2'::uuid),
     (2, '51602300-0000-4000-8000-000000000006'::uuid, '51602000-0000-4000-8000-0000000000a1'::uuid),
     (3, '51602300-0000-4000-8000-000000000002'::uuid, '51602000-0000-4000-8000-0000000000b1'::uuid),
     (4, '51602300-0000-4000-8000-000000000006'::uuid, null::uuid)
   ) as x (n, id, uid)),
  array['true', 'false', 'true', 'false'],
  'private.proposal_visible(): the author always, the others only when published'
);

select * from finish();
rollback;
