-- Issue #516 (DB-7 «Novità» and «Proposte», point 3): policies and privileges, explicit: every
-- privilege given by default to anon and authenticated is revoked before any grant.
--
-- Who sees what:
-- - app_releases, app_release_highlights: ours, the same for everybody. Every signed-in user
--   reads the published ones (published_at <= now(); a highlight with its published release)
--   directly, without the column proposal_id (column privileges: reading it gives 42501).
--   Never anon. No write from anon or authenticated (CA-6 as updated in #516): only a
--   migration, the team from Supabase, or the administrative key (service_role).
-- - feature_proposals, feature_proposal_votes, feature_proposal_steps, user_news_states,
--   household_preview_groups, preview_features, preview_feedback: no privilege for anon and
--   authenticated (42501 for every direct select, insert, update and delete). RLS on, with
--   the explicit denials below, so that a privilege given by mistake still returns no row.
--   The app reads and writes only through the functions of the rpc_functions migration.
-- - service_role keeps its privileges on the 9 tables, as on every other table of public
--   (review of PR #746): the tests of B5 and B6 prepare their releases, proposals and
--   features in preview with the administrative key and remove them in the `finally`. Its
--   updates go through the triggers like the ones of the team.
-- - Functions: the public ones of DB-7 to authenticated only (never anon, nor service_role:
--   the fixtures call them with the session of the user); the private ones to nobody of the
--   API.
-- Every policy is `to authenticated`; no policy of DB-7 reads a table that reads it back.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.app_releases from public, anon, authenticated;
revoke all on table public.app_release_highlights from public, anon, authenticated;
revoke all on table public.user_news_states from public, anon, authenticated;
revoke all on table public.feature_proposals from public, anon, authenticated;
revoke all on table public.feature_proposal_votes from public, anon, authenticated;
revoke all on table public.feature_proposal_steps from public, anon, authenticated;
revoke all on table public.household_preview_groups from public, anon, authenticated;
revoke all on table public.preview_features from public, anon, authenticated;
revoke all on table public.preview_feedback from public, anon, authenticated;

-- Every column but proposal_id.
grant select (id, published_at, kind, title, body, headline, try_path, created_at)
  on table public.app_releases to authenticated;
grant select (id, release_id, position, icon, title, line, credit_topic, created_at)
  on table public.app_release_highlights to authenticated;

-- app_releases (ours, not data of a household)
drop policy if exists app_releases_select on public.app_releases;
create policy app_releases_select on public.app_releases
  for select to authenticated
  using (published_at <= now());

drop policy if exists app_releases_insert on public.app_releases;
create policy app_releases_insert on public.app_releases
  for insert to authenticated
  with check (false);

drop policy if exists app_releases_update on public.app_releases;
create policy app_releases_update on public.app_releases
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists app_releases_delete on public.app_releases;
create policy app_releases_delete on public.app_releases
  for delete to authenticated
  using (false);

-- app_release_highlights (ours): the rows of a published release. The subquery reads
-- app_releases under its own policy (published only); app_releases never reads this table.
drop policy if exists app_release_highlights_select on public.app_release_highlights;
create policy app_release_highlights_select on public.app_release_highlights
  for select to authenticated
  using (
    exists (
      select 1
      from public.app_releases r
      where r.id = release_id
        and r.published_at <= now()
    )
  );

drop policy if exists app_release_highlights_insert on public.app_release_highlights;
create policy app_release_highlights_insert on public.app_release_highlights
  for insert to authenticated
  with check (false);

drop policy if exists app_release_highlights_update on public.app_release_highlights;
create policy app_release_highlights_update on public.app_release_highlights
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists app_release_highlights_delete on public.app_release_highlights;
create policy app_release_highlights_delete on public.app_release_highlights
  for delete to authenticated
  using (false);

-- The tables read and written only through the functions: an explicit denial for each
-- command (no privilege anyway).
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'user_news_states', 'feature_proposals', 'feature_proposal_votes', 'feature_proposal_steps',
    'household_preview_groups', 'preview_features', 'preview_feedback'
  ] loop
    execute format('drop policy if exists %I on public.%I', v_table || '_select', v_table);
    execute format('create policy %I on public.%I for select to authenticated using (false)', v_table || '_select', v_table);
    execute format('drop policy if exists %I on public.%I', v_table || '_insert', v_table);
    execute format('create policy %I on public.%I for insert to authenticated with check (false)', v_table || '_insert', v_table);
    execute format('drop policy if exists %I on public.%I', v_table || '_update', v_table);
    execute format('create policy %I on public.%I for update to authenticated using (false) with check (false)', v_table || '_update', v_table);
    execute format('drop policy if exists %I on public.%I', v_table || '_delete', v_table);
    execute format('create policy %I on public.%I for delete to authenticated using (false)', v_table || '_delete', v_table);
  end loop;
end;
$$;

-- ===========================================================================
-- Functions
-- ===========================================================================

-- The functions of the app: authenticated only.
revoke execute on function public.get_news_status() from public, anon, authenticated, service_role;
grant execute on function public.get_news_status() to authenticated;

revoke execute on function public.get_news() from public, anon, authenticated, service_role;
grant execute on function public.get_news() to authenticated;

revoke execute on function public.mark_news_opened() from public, anon, authenticated, service_role;
grant execute on function public.mark_news_opened() to authenticated;

revoke execute on function public.mark_news_sheet_shown(uuid) from public, anon, authenticated, service_role;
grant execute on function public.mark_news_sheet_shown(uuid) to authenticated;

revoke execute on function public.list_proposals(text) from public, anon, authenticated, service_role;
grant execute on function public.list_proposals(text) to authenticated;

revoke execute on function public.list_my_proposals() from public, anon, authenticated, service_role;
grant execute on function public.list_my_proposals() to authenticated;

revoke execute on function public.get_proposal(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_proposal(uuid) to authenticated;

revoke execute on function public.submit_proposal(text, text, boolean, uuid) from public, anon, authenticated, service_role;
grant execute on function public.submit_proposal(text, text, boolean, uuid) to authenticated;

revoke execute on function public.set_proposal_vote(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_proposal_vote(uuid, boolean) to authenticated;

revoke execute on function public.set_proposal_thanks(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_proposal_thanks(uuid, boolean) to authenticated;

revoke execute on function public.get_my_proposals_export() from public, anon, authenticated, service_role;
grant execute on function public.get_my_proposals_export() to authenticated;

revoke execute on function public.get_preview_group() from public, anon, authenticated, service_role;
grant execute on function public.get_preview_group() to authenticated;

revoke execute on function public.set_preview_group(boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_preview_group(boolean) to authenticated;

revoke execute on function public.list_active_preview_features() from public, anon, authenticated, service_role;
grant execute on function public.list_active_preview_features() to authenticated;

revoke execute on function public.answer_preview(text, public.preview_answer) from public, anon, authenticated, service_role;
grant execute on function public.answer_preview(text, public.preview_answer) to authenticated;

-- Private functions of DB-7: nobody of the API (their owner runs them from the functions
-- above and from the triggers).
revoke execute on function private.proposal_visible(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.proposal_credit(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.news_baseline(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.news_highlights(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.preview_active_features(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.app_releases_check_highlights() from public, anon, authenticated, service_role;
revoke execute on function private.feature_proposals_before_update() from public, anon, authenticated, service_role;
revoke execute on function private.news_caller() from public, anon, authenticated, service_role;
revoke execute on function private.proposal_caller() from public, anon, authenticated, service_role;
revoke execute on function private.preview_group_of(uuid) from public, anon, authenticated, service_role;
