-- Issue #859 (for page A14 #547 «Profilo del figlio e modifica»): two new columns of
-- child_profiles.
--
-- 1. notes: the free short notes of the child («Note», max 300 characters), null when not
--    written. Allowed by the privacy skill («note libere brevi»); the edit sheet warns that
--    no health information goes here. Line breaks are kept (the page shows them), every
--    other whitespace run becomes one space, every line is trimmed, at most one empty line
--    between two paragraphs, no empty line at the start or at the end.
-- 2. sizes_updated_by_member_id: the adult of the same household who last changed the
--    sizes («Aggiornate a settembre da Laura»). Written only by the database (the trigger
--    child_profiles_before_write, so also by save_child_profile()), never by the app: no
--    column privilege. Null without sizes, or when that adult is removed from the household
--    (`on delete set null`: the row becomes «Aggiornate a settembre.» without a name).
--
-- RLS is unchanged: both columns are read and written with the rest of the profile, only by
-- the adults with an account of the child's household. Free texts are never written to logs,
-- errors, analytics or URLs.

-- ---------------------------------------------------------------------------
-- Used by the check constraint below (so it must exist before it) and by the trigger
-- child_profiles_before_write: the normalised form of the notes, null when empty.
-- ---------------------------------------------------------------------------
create or replace function private.child_notes_normalized(p_notes text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    btrim(
      regexp_replace(
        (
          select string_agg(btrim(regexp_replace(l.line, '\s+', ' ', 'g')), E'\n' order by l.n)
          from regexp_split_to_table(regexp_replace(p_notes, E'\r\n?', E'\n', 'g'), E'\n')
            with ordinality as l (line, n)
        ),
        E'\n{3,}', E'\n\n', 'g'
      ),
      E'\n'
    ),
    ''
  );
$$;

-- Evaluated as the caller by the check constraint and by the trigger (the admin client of
-- the page tests writes too).
revoke execute on function private.child_notes_normalized(text) from public, anon;
grant execute on function private.child_notes_normalized(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The columns
-- ---------------------------------------------------------------------------
alter table public.child_profiles
  add column notes text,
  add column sizes_updated_by_member_id uuid;

alter table public.child_profiles
  add constraint child_profiles_notes_normalized check (notes = private.child_notes_normalized(notes)),
  add constraint child_profiles_notes_length check (char_length(notes) between 1 and 300),
  -- Always a member of the household of the child; the database checks in the trigger that
  -- it is an adult.
  add constraint child_profiles_sizes_updated_by_fkey foreign key (sizes_updated_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (sizes_updated_by_member_id),
  -- An author only when there are sizes (and so a time of their last change).
  add constraint child_profiles_sizes_updated_by_needs_sizes check (
    sizes_updated_by_member_id is null or sizes_updated_at is not null
  );

-- Index of the foreign key (the `set null` when a member is removed).
create index child_profiles_sizes_updated_by_member_id_idx
  on public.child_profiles (sizes_updated_by_member_id)
  where sizes_updated_by_member_id is not null;
