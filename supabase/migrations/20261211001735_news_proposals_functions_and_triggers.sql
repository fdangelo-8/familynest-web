-- Issue #516 (DB-7 «Novità» and «Proposte»): the single rules in private and the triggers.
--
-- One source for each rule (LEZIONI: rules copied in two functions → one source in private):
-- - private.proposal_visible(p_proposal_id, p_uid): a proposal is visible to its author
--   always, to everybody else only with published_at not null (D10, condition c of the
--   opinion of legale-privacy). Every function of the proposals uses it.
-- - private.proposal_credit(p_proposal_id): the thanks of a release or of a highlight:
--   'none' (no proposal), 'anonymous' (a proposal, but no name), 'name' with the CURRENT
--   household_members.name of the author, only when thank_by_name is on, the author still
--   exists and has a row in household_members, and the proposal is published (a proposal
--   withdrawn by the team gives 'anonymous'; review of PR #746). Only get_news() and the
--   sheet of get_news_status() use it: the name never leaves the database in another way.
-- - private.news_baseline(p_uid): from when a release is «new» for an account:
--   user_news_states.last_opened_at, or the creation of the account when never opened.
-- - private.news_highlights(p_release_id): the highlights of a release as get_news() and the
--   sheet return them (never proposal_id).
-- - private.preview_active_features(p_household_id): the features in preview active for a
--   household (the household in the group, ends_on not before today in Europe/Rome).
--
-- Triggers:
-- - app_releases_highlights_count (constraint trigger, deferred to the end of the
--   transaction, decision 2 of the coordinator): a major release has 1 to 3 highlights, a
--   small one none. 23514 otherwise.
-- - feature_proposals_before_update: keeps a proposal coherent when the team changes it from
--   Supabase (point 5) and when the account of the author is deleted (point 6):
--   * author_user_id becomes null (on delete set null of auth.users, in any way the account
--     goes, in the same transaction): a proposal not 'released' is deleted with its steps
--     and every vote (the update is skipped); a 'released' one keeps title, area, status,
--     dates and steps, with body emptied and thank_by_name off;
--   * status changes: a new step with the new status and today in Europe/Rome (the team adds
--     the note to the step); from 'received' to any state but 'not_now' published_at = now()
--     when null ('not_now' does not publish: [L5] of B6); to 'released' released_at = now()
--     when null;
--   * published_at set back to null by the team withdraws the proposal: nothing to do here,
--     every function reads it through private.proposal_visible();
--   * updated_at = now().
--   It runs as the role of the update: the team (database owner), service_role (the
--   administrative key of the tests of B5 and B6, which has the privileges of the table), or
--   the owner of feature_proposals for the cascade of the foreign key (also when
--   supabase_auth_admin deletes the account). anon and authenticated cannot update the table.
--
-- The database never reads the texts of a proposal: the moderation follows the written rules
-- of legale-privacy (docs/legale/) before every publication.

-- ===========================================================================
-- Single rules
-- ===========================================================================

create or replace function private.proposal_visible(p_proposal_id uuid, p_uid uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.feature_proposals p
    where p.id = p_proposal_id
      and (
        p.published_at is not null
        or (p_uid is not null and p.author_user_id = p_uid)
      )
  );
$$;

create or replace function private.proposal_credit(p_proposal_id uuid)
returns table (credit text, credit_name text)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_name text;
begin
  if p_proposal_id is null
     or not exists (select 1 from public.feature_proposals p where p.id = p_proposal_id) then
    credit := 'none';
    credit_name := null;
    return next;
    return;
  end if;

  select m.name into v_name
  from public.feature_proposals p
  join public.household_members m on m.user_id = p.author_user_id
  where p.id = p_proposal_id
    and p.thank_by_name
    and p.author_user_id is not null
    and p.published_at is not null
  limit 1;

  if v_name is null then
    credit := 'anonymous';
    credit_name := null;
  else
    credit := 'name';
    credit_name := v_name;
  end if;
  return next;
end;
$$;

create or replace function private.news_baseline(p_uid uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select s.last_opened_at from public.user_news_states s where s.user_id = p_uid),
    (select u.created_at from auth.users u where u.id = p_uid)
  );
$$;

create or replace function private.news_highlights(p_release_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'icon', h.icon,
        'title', h.title,
        'line', h.line,
        'credit', c.credit,
        'credit_name', c.credit_name,
        'credit_topic', h.credit_topic
      )
      order by h.position
    ),
    '[]'::jsonb
  )
  from public.app_release_highlights h
  cross join lateral private.proposal_credit(h.proposal_id) c
  where h.release_id = p_release_id;
$$;

create or replace function private.preview_active_features(p_household_id uuid)
returns setof public.preview_features
language sql
stable
set search_path = ''
as $$
  select f.*
  from public.preview_features f
  where exists (
      select 1 from public.household_preview_groups g where g.household_id = p_household_id
    )
    and f.ends_on >= (now() at time zone 'Europe/Rome')::date;
$$;

-- ===========================================================================
-- A major release has 1 to 3 highlights, a small one none (end of the transaction)
-- ===========================================================================

-- Security definer (security review of PR #746): a deferred trigger runs at the end of the
-- transaction as the role that is current then, which may have no privilege on these tables
-- (for example supabase_auth_admin deleting an account from the Auth panel, whose cascade
-- reaches the releases). It reads only, so it needs no block for the errors of class 23.
create or replace function private.app_releases_check_highlights()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_release_ids uuid[];
begin
  -- OLD is null for a new row: both ids, the null one matches nothing.
  if tg_table_name = 'app_releases' then
    v_release_ids := array[new.id];
  elsif tg_op = 'DELETE' then
    v_release_ids := array[old.release_id];
  else
    v_release_ids := array[new.release_id, old.release_id];
  end if;

  if exists (
    select 1
    from public.app_releases r
    cross join lateral (
      select count(*) as n from public.app_release_highlights h where h.release_id = r.id
    ) c
    where r.id = any (v_release_ids)
      and (
        (r.kind = 'major' and c.n not between 1 and 3)
        or (r.kind = 'small' and c.n <> 0)
      )
  ) then
    raise exception 'a major release has 1 to 3 highlights, a small release none' using errcode = '23514';
  end if;

  return null;
end;
$$;

create constraint trigger app_releases_highlights_count
  after insert or update of kind on public.app_releases
  deferrable initially deferred
  for each row execute function private.app_releases_check_highlights();

-- Only when a row arrives, leaves or moves to another release: the proposal_id set to null by
-- the deletion of a proposal (or of an account) does not even queue the check.
create constraint trigger app_release_highlights_count
  after insert or delete or update of release_id on public.app_release_highlights
  deferrable initially deferred
  for each row execute function private.app_releases_check_highlights();

-- ===========================================================================
-- Moderation by the team and deletion of the account of the author
-- ===========================================================================

create or replace function private.feature_proposals_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The account of the author is gone (or the team removed the author).
  if old.author_user_id is not null and new.author_user_id is null then
    if new.status <> 'released' then
      delete from public.feature_proposals p where p.id = old.id;
      return null;
    end if;
    new.body := '';
    new.thank_by_name := false;
  end if;

  if new.status is distinct from old.status then
    insert into public.feature_proposal_steps (proposal_id, status, happened_on)
    values (new.id, new.status, (now() at time zone 'Europe/Rome')::date);

    if old.status = 'received' and new.status <> 'not_now' and new.published_at is null then
      new.published_at := now();
    end if;

    if new.status = 'released' and new.released_at is null then
      new.released_at := now();
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger feature_proposals_before_update
  before update on public.feature_proposals
  for each row execute function private.feature_proposals_before_update();
