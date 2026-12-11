-- DB-7 (issue #516): deletion of the account and export, CA-48 … CA-51.
-- Created here, as database owner, before any session (users 51604000-…):
--   Nest A «Casa Prova A»: A2 «Aldo» (administrator), A1 «Anna», A3 «Ada»;
--   Nest B «Casa Prova B»: B1 «Bea».
-- A1 and A3 have the same proposals: new (n), planned (p), not_now not published (z),
-- released with the name on (r), linked to a release. A2 has Q (new). Votes: A1 and A3 on
-- their own and on Q; A2 on n and r of both. A1 and A3 answered a feature in preview (Nest A
-- in the group, turned on by A1) and opened the Novità.
-- A1 is deleted with private.delete_account() (CA-48), A3 by deleting its row of auth.users
-- directly as the administrator of the database (CA-49).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('51604000-0000-4000-8000-0000000000' || u.n)::uuid,
       'authenticated', 'authenticated', 'acc-' || u.n || '@example.com', '{}'::jsonb, now() - interval '90 days', now()
from (values ('a1'), ('a2'), ('a3'), ('b1')) as u (n);

insert into public.households (id, name, household_type)
values
  ('51604100-0000-4000-8000-00000000000a', 'Casa Prova A', 'family_with_children'),
  ('51604100-0000-4000-8000-00000000000b', 'Casa Prova B', 'family_with_children');

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values
  ('51604200-0000-4000-8000-0000000000a2', '51604100-0000-4000-8000-00000000000a', 'adult', 'Aldo', 'pomodoro',
   '51604000-0000-4000-8000-0000000000a2', true, now() - interval '90 days', now() - interval '90 days'),
  ('51604200-0000-4000-8000-0000000000a1', '51604100-0000-4000-8000-00000000000a', 'adult', 'Anna', 'glicine',
   '51604000-0000-4000-8000-0000000000a1', false, now() - interval '89 days', now() - interval '90 days'),
  ('51604200-0000-4000-8000-0000000000a3', '51604100-0000-4000-8000-00000000000a', 'adult', 'Ada', 'salvia',
   '51604000-0000-4000-8000-0000000000a3', false, now() - interval '88 days', now() - interval '90 days'),
  ('51604200-0000-4000-8000-0000000000b1', '51604100-0000-4000-8000-00000000000b', 'adult', 'Bea', 'pomodoro',
   '51604000-0000-4000-8000-0000000000b1', true, now() - interval '87 days', now() - interval '87 days');

-- Proposals: 51604300-0000-4000-8000-000000000<author><kind>, kind c new, d planned,
-- e not_now (not published), f released; Q of A2 is …000000000a20.
insert into public.feature_proposals (id, author_user_id, title, body, status, published_at, released_at, thank_by_name)
select ('51604300-0000-4000-8000-000000000' || a.n || k.k)::uuid, ('51604000-0000-4000-8000-0000000000' || a.n)::uuid,
       k.title || ' ' || a.n, 'Il testo di ' || a.n, k.status::public.proposal_status,
       case when k.k <> 'e' then now() - interval '10 days' end,
       case when k.k = 'f' then now() - interval '2 days' end,
       k.k = 'f'
from (values ('a1'), ('a3')) as a (n),
     (values ('c', 'Nuova', 'new'), ('d', 'Prevista', 'planned'), ('e', 'Non ora', 'not_now'), ('f', 'Rilasciata', 'released')) as k (k, title, status)
union all
select '51604300-0000-4000-8000-000000000a20'::uuid, '51604000-0000-4000-8000-0000000000a2', 'Proposta del vicino', 'Testo segreto del vicino',
       'new', now() - interval '10 days', null, false;

insert into public.feature_proposal_steps (proposal_id, status, happened_on, team_note)
select p.id, 'received', current_date - 12, null from public.feature_proposals p where p.id::text like '51604300%'
union all
select p.id, p.status, current_date - 10, 'Nota del team' from public.feature_proposals p
where p.id::text like '51604300%' and p.status <> 'new';

insert into public.feature_proposal_votes (proposal_id, user_id)
select ('51604300-0000-4000-8000-000000000' || a.n || k)::uuid, ('51604000-0000-4000-8000-0000000000' || a.n)::uuid
from (values ('a1'), ('a3')) as a (n), unnest(array['c', 'd', 'e', 'f']) k
union all
select '51604300-0000-4000-8000-000000000a20'::uuid, ('51604000-0000-4000-8000-0000000000' || a.n)::uuid
from (values ('a1'), ('a3'), ('a2')) as a (n)
union all
select ('51604300-0000-4000-8000-000000000' || a.n || k)::uuid, '51604000-0000-4000-8000-0000000000a2'::uuid
from (values ('a1'), ('a3')) as a (n), unnest(array['c', 'f']) k;

insert into public.app_releases (id, published_at, kind, title, body, headline, proposal_id)
values
  ('51604400-0000-4000-8000-0000000000a1', now() - interval '1 day', 'small', 'Uscita di Anna', 'Testo.', 'Uscita di Anna',
   '51604300-0000-4000-8000-000000000a1f'),
  ('51604400-0000-4000-8000-0000000000a3', now() - interval '1 day', 'small', 'Uscita di Ada', 'Testo.', 'Uscita di Ada',
   '51604300-0000-4000-8000-000000000a3f'),
  ('51604400-0000-4000-8000-0000000000f1', now() - interval '2 days', 'major', 'Uscita grande', 'Testo.', 'Uscita grande',
   null);
-- A row of the sheet linked to the new proposal of A1: its proposal_id becomes null when A1
-- is deleted (the deferred check of the rows must not fail, security review of PR #746).
insert into public.app_release_highlights (release_id, position, icon, title, line, proposal_id, credit_topic)
values ('51604400-0000-4000-8000-0000000000f1', 1, 'sparkles', 'Nuova', 'Grazie.',
        '51604300-0000-4000-8000-000000000a1c', 'la proposta');

-- The deferred checks of the releases, run now (as at the end of the transaction) by the
-- current role: 'ok' or the SQLSTATE. Created in pg_temp: gone with the session.
create function pg_temp.deferred_checks()
returns text
language plpgsql
as $$
begin
  set constraints public.app_releases_highlights_count, public.app_release_highlights_count immediate;
  set constraints public.app_releases_highlights_count, public.app_release_highlights_count deferred;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;

insert into public.preview_features (id, key, name, ends_on)
values ('51604500-0000-4000-8000-000000000001', 'menu-settimana', 'Menu della settimana', current_date + 30);
insert into public.household_preview_groups (household_id, enabled_by_member_id, enabled_at)
values ('51604100-0000-4000-8000-00000000000a', '51604200-0000-4000-8000-0000000000a1', now() - interval '3 days');
insert into public.preview_feedback (household_id, member_id, feature_id, answer)
select '51604100-0000-4000-8000-00000000000a', ('51604200-0000-4000-8000-0000000000' || a.n)::uuid,
       '51604500-0000-4000-8000-000000000001', 'ok'
from (values ('a1'), ('a2'), ('a3')) as a (n);
insert into public.user_news_states (user_id, last_opened_at)
select ('51604000-0000-4000-8000-0000000000' || a.n)::uuid, now() - interval '1 hour'
from (values ('a1'), ('a2'), ('a3')) as a (n);

create temp table before_request as
select p.* from public.feature_proposals p where p.author_user_id = '51604000-0000-4000-8000-0000000000a1';

-- ---------------------------------------------------------------------------
-- CA-51: the export of A1
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"51604000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(p ->> 'title' order by p ->> 'title') from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p),
  array['Non ora a1', 'Nuova a1', 'Prevista a1', 'Rilasciata a1'],
  'CA-51: the four proposals of A1'
);
select is(
  (select p - 'created_at' - 'published_at' - 'released_at' - 'steps'
   from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p
   where p ->> 'title' = 'Rilasciata a1'),
  '{"area": null, "body": "Il testo di a1", "title": "Rilasciata a1", "status": "released", "thank_by_name": true, "thank_by_name_changed_at": null}'::jsonb,
  'CA-51: with title, description, area, status, flag and the date of the choice (proof of the consent)'
);
select is(
  (select jsonb_array_length(p -> 'steps') || ' ' || (p -> 'steps' -> 1 ->> 'team_note')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p
   where p ->> 'title' = 'Rilasciata a1'),
  '2 Nota del team',
  'CA-51: with the dates and the steps with the note'
);
select is(
  (select array_agg(v ->> 'title' order by v ->> 'title') from jsonb_array_elements(public.get_my_proposals_export() -> 'votes') v),
  array['Non ora a1', 'Nuova a1', 'Prevista a1', 'Proposta del vicino', 'Rilasciata a1'],
  'CA-51: the titles of the proposals voted (Q of A2 among them)'
);
select is(
  (select (public.get_my_proposals_export() -> 'preview_answers' -> 0) - 'answered_at'),
  '{"name": "Menu della settimana", "answer": "ok"}'::jsonb,
  'CA-51: with the answer to the preview'
);
select is(
  (select jsonb_object_keys(public.get_my_proposals_export() -> 'news') order by 1 limit 1),
  'last_opened_at',
  'CA-51: with the state of the Novità'
);
select is(
  (select count(*)::integer from (select public.get_my_proposals_export()::text as t) x
   where x.t ~ '[0-9a-f]{8}-[0-9a-f]{4}-' or x.t ~ '(Aldo|Testo segreto|acc-a2|Ada|a3)'),
  0,
  'CA-51: no id, no name, text or vote of A2 or of others'
);
set local request.jwt.claims to '{"sub":"51604000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  public.get_my_proposals_export(),
  '{"news": null, "votes": [], "proposals": [], "preview_answers": []}'::jsonb,
  'CA-51: B1 receives only his own data (nothing)'
);

-- ---------------------------------------------------------------------------
-- The name only for a published proposal (review of PR #746)
-- ---------------------------------------------------------------------------
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51604400-0000-4000-8000-0000000000a1'),
  row('name'::text, 'Anna'::text),
  'the release of the proposal of A1 (published, name on) is credited with her name'
);
reset role;
update public.feature_proposals set published_at = null where id = '51604300-0000-4000-8000-000000000a1f';
set local role authenticated;
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51604400-0000-4000-8000-0000000000a1'),
  row('anonymous'::text, null::text),
  'withdrawn by the team, the same proposal gives no name any more'
);
reset role;
update public.feature_proposals set published_at = now() - interval '10 days' where id = '51604300-0000-4000-8000-000000000a1f';
set local role authenticated;

-- ---------------------------------------------------------------------------
-- CA-50: a request of deletion, during the 14 days
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"51604000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$ select public.request_account_deletion(false) $$, 'CA-50: A1 asks to delete the account');
reset role;
select is(
  (select count(*)::integer from (
     select * from public.feature_proposals p where p.author_user_id = '51604000-0000-4000-8000-0000000000a1'
     except select * from before_request) x)
  + (select count(*)::integer from before_request),
  4,
  'CA-50: the proposals of A1 are unchanged'
);

-- ---------------------------------------------------------------------------
-- CA-48: private.delete_account()
-- ---------------------------------------------------------------------------
select ok(private.delete_account('51604000-0000-4000-8000-0000000000a1', now()), 'CA-48: the account of A1 is deleted');

select is(
  (select array_agg(p.id::text order by p.id) from public.feature_proposals p where p.id::text like '51604300-0000-4000-8000-000000000a1%'),
  array['51604300-0000-4000-8000-000000000a1f'],
  'CA-48: the new, planned and not_now proposals are gone; the released one stays'
);
select is(
  (select row(p.author_user_id, p.body, p.thank_by_name, p.title, p.status) from public.feature_proposals p
   where p.id = '51604300-0000-4000-8000-000000000a1f'),
  row(null::uuid, ''::text, false, 'Rilasciata a1'::text, 'released'::public.proposal_status),
  'CA-48: the released one without author, body and name, with title and status'
);
select is(
  (select array_agg(v.user_id) from public.feature_proposal_votes v where v.proposal_id = '51604300-0000-4000-8000-000000000a1f'),
  array['51604000-0000-4000-8000-0000000000a2']::uuid[],
  'CA-48: the vote of A2 on the released one stays, the one of A1 is gone'
);
select is(
  (select row(
     (select count(*)::integer from public.feature_proposal_votes v where v.user_id = '51604000-0000-4000-8000-0000000000a1'),
     (select count(*)::integer from public.feature_proposal_votes v where v.proposal_id = '51604300-0000-4000-8000-000000000a20'),
     (select count(*)::integer from public.feature_proposal_steps s
      where s.proposal_id in ('51604300-0000-4000-8000-000000000a1c', '51604300-0000-4000-8000-000000000a1d', '51604300-0000-4000-8000-000000000a1e')),
     (select count(*)::integer from public.feature_proposal_steps s where s.proposal_id = '51604300-0000-4000-8000-000000000a1f'))),
  row(0, 2, 0, 2),
  'CA-48: no vote of A1 (Q down to 2), no step of the deleted proposals, the steps of the released one stay'
);
select is(
  (select row(
     (select count(*)::integer from public.preview_feedback a where a.member_id = '51604200-0000-4000-8000-0000000000a1'),
     (select count(*)::integer from public.user_news_states s where s.user_id = '51604000-0000-4000-8000-0000000000a1'),
     (select count(*)::integer from public.preview_feedback a where a.member_id = '51604200-0000-4000-8000-0000000000a2'))),
  row(0, 0, 1),
  'CA-48: the answer to the preview and the state of the Novità of A1 are gone (not the ones of A2)'
);
select is(
  (select row(g.enabled_by_member_id, g.enabled_at = now() - interval '3 days') from public.household_preview_groups g
   where g.household_id = '51604100-0000-4000-8000-00000000000a'),
  row(null::uuid, true),
  'CA-48: Nest A stays in the group, turned on by nobody'
);
select is(
  (select row(h.proposal_id, h.credit_topic) from public.app_release_highlights h
   where h.release_id = '51604400-0000-4000-8000-0000000000f1'),
  row(null::uuid, 'la proposta'::text),
  'CA-48: the row of the sheet linked to a deleted proposal keeps its topic, without proposal'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"51604000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51604400-0000-4000-8000-0000000000a1'),
  row('anonymous'::text, null::text),
  'CA-48: the release of the proposal of A1 is credited «Proposta da una famiglia» (anonymous)'
);
select is(
  (select n.highlights -> 0 ->> 'credit' from public.get_news() n where n.id = '51604400-0000-4000-8000-0000000000f1'),
  'none',
  'CA-48: the row of the sheet has no credit any more'
);
-- Security review of PR #746: the deferred checks run as the role current at the end of the
-- transaction (supabase_auth_admin, when the account is deleted from the Auth panel; the
-- tests cannot take that role). anon has no privilege at all on the releases: the checks
-- still pass, so the deletion always completes.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  pg_temp.deferred_checks(),
  'ok',
  'the deferred checks of the releases pass also as a role without any privilege on them'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-49: the row of auth.users deleted by the administrator
-- ---------------------------------------------------------------------------
select isnt_empty(
  $$ delete from auth.users u where u.id = '51604000-0000-4000-8000-0000000000a3' returning u.id $$,
  'CA-49: the account of A3 is deleted directly'
);
select is(
  (select array_agg(p.id::text order by p.id) from public.feature_proposals p where p.id::text like '51604300-0000-4000-8000-000000000a3%'),
  array['51604300-0000-4000-8000-000000000a3f'],
  'CA-49: as CA-48, only the released one stays'
);
select is(
  (select row(p.author_user_id, p.body, p.thank_by_name) from public.feature_proposals p
   where p.id = '51604300-0000-4000-8000-000000000a3f'),
  row(null::uuid, ''::text, false),
  'CA-49: without author, body and name'
);
select is(
  (select row(
     (select count(*)::integer from public.feature_proposal_votes v where v.user_id = '51604000-0000-4000-8000-0000000000a3'),
     (select count(*)::integer from public.feature_proposal_votes v where v.proposal_id = '51604300-0000-4000-8000-000000000a3f'),
     (select count(*)::integer from public.feature_proposal_votes v where v.proposal_id = '51604300-0000-4000-8000-000000000a20'),
     (select count(*)::integer from public.preview_feedback a where a.member_id = '51604200-0000-4000-8000-0000000000a3'),
     (select count(*)::integer from public.user_news_states s where s.user_id = '51604000-0000-4000-8000-0000000000a3'))),
  row(0, 1, 1, 0, 0),
  'CA-49: votes, answer and state of A3 are gone; the vote of A2 on the released one stays'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"51604000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select is(
  (select row(n.credit, n.credit_name) from public.get_news() n where n.id = '51604400-0000-4000-8000-0000000000a3'),
  row('anonymous'::text, null::text),
  'CA-49: the release of the proposal of A3 is anonymous'
);
select is(
  (select row(g.is_mine, g.thank_by_name, g.body) from public.get_proposal('51604300-0000-4000-8000-000000000a3f') g),
  row(false, null::boolean, ''::text),
  'get_proposal of a released proposal without author: is_mine false (never null)'
);
select is(
  (select array_agg(l.id::text order by l.id) from public.list_proposals('done') l where l.id::text like '51604300%'),
  array['51604300-0000-4000-8000-000000000a1f', '51604300-0000-4000-8000-000000000a3f'],
  'the released proposals of deleted accounts are still listed'
);
reset role;

-- The deferred checks of the releases do not depend on the role (security review of PR #746).
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.app_releases_check_highlights()'::regprocedure),
  'the function of the deferred checks is security definer with an empty search_path'
);
select is(
  (select array_agg(a.attname::text)
   from pg_trigger t
   join pg_attribute a on a.attrelid = t.tgrelid and a.attnum = any (t.tgattr::smallint[])
   where t.tgrelid = 'public.app_release_highlights'::regclass and t.tgname = 'app_release_highlights_count'),
  array['release_id'],
  'the check of the rows is queued by an update only when release_id changes (not by proposal_id set to null)'
);

-- The household is deleted: its row of the group goes with it.
delete from public.households where id = '51604100-0000-4000-8000-00000000000a';
select is(
  (select count(*)::integer from public.household_preview_groups g where g.household_id = '51604100-0000-4000-8000-00000000000a')
  + (select count(*)::integer from public.preview_feedback a where a.household_id = '51604100-0000-4000-8000-00000000000a'),
  0,
  'a deleted household leaves no row of the group and no answer'
);

select * from finish();
rollback;
