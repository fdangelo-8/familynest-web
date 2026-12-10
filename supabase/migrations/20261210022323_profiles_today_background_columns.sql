-- Issue #533 (DB-23 «Sfondo come preferenza personale», plan #501), for B23 #400: the
-- background of Oggi chosen by each account, stored in its profile next to the appearance.
--
-- Personal (decision 69) and the same on every device of the person (computer, board 08
-- «La scelta vale su tutti i tuoi dispositivi»): one value per account, not per member.
-- Profiles are already personal: the policies profiles_select and profiles_update (base
-- schema, unchanged) allow only the row of the caller, so the other adults of the same
-- household (administrators included) and every other household never read or change
-- them; anon reads no row. The grant that lets the app change the two columns is in the
-- profiles_today_background_grants migration.
--
-- Both columns are mandatory with a default: the existing profiles get the defaults when
-- the columns are added, and every new account gets them from its first day (no backfill).
-- The tint is kept also when the background is not «Semplice» (rule 2): no constraint ties
-- the two columns; the page uses the tint only with 'plain'.
--
-- Stored personal data (privacy skill): two aesthetic choices of an adult, no free text,
-- nothing about children. THE PHOTO NEVER ENTERS THE DATABASE (decision 69, rule 3): with
-- 'photo' only the choice is stored; no column for file, path, URL, name, size or preview,
-- no table, no Storage bucket. Both go with the profile when the account is deleted
-- (profiles.id references auth.users on delete cascade).

alter table public.profiles
  -- «Sfondo di Oggi» (sf1-01): «La casa» by default, the only scene at launch.
  add column today_background public.today_background not null default 'house',
  -- The tint of «Semplice» (sf1-10): «Salvia» by default.
  add column today_background_tint public.today_background_tint not null default 'sage';

comment on column public.profiles.today_background is
  'Background at the top of Oggi (sf1-01, #533). With photo only the choice is stored: the photo stays on the device.';
comment on column public.profiles.today_background_tint is
  'Tint of the plain background (sf1-10, #533). Kept when another background is chosen.';
