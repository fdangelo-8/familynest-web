-- Issue #529 (DB-19 «Contatti», for page B19 #385): the contacts of a household.
--
-- One address book per household: the useful numbers of the whole house, written by an
-- adult and seen by every adult of the household. The teachers of the children are
-- contacts too, written once: the profile of the child (through the view
-- public.child_teachers) and the contacts page read the same row. A teacher is a contact
-- with teacher_order not null: the child is for_member_id, the place in the profile is
-- teacher_order (1 … 5), the subject is role, the category is always school_sports.
--
-- RLS is enabled here, in the same migration that creates the table. Policies and grants
-- are in the contacts_policies_and_grants migration: until then RLS denies every row to
-- the API roles, and the privileges given by default are revoked below.
-- Normalisation, the household and the author set by the database, the teacher rules and
-- the limits (200 contacts per household, 5 teachers per child) are enforced by the
-- triggers of the contacts_functions_and_triggers migration.
--
-- Deletions:
-- - household deleted → its contacts (`on delete cascade`);
-- - child removed from the household → his teachers are deleted (before delete trigger of
--   household_members, contacts_functions_and_triggers); his other contacts stay, «Tutta la
--   casa» (`on delete set null (for_member_id)`);
-- - adult who leaves or deletes the account → the contacts stay with the household, without
--   author (`on delete set null (created_by_member_id)`).
-- No soft delete: «Elimina il contatto» deletes the row.
--
-- Stored personal data (privacy skill, issue #529): of third persons who do not use the
-- app, name, phone, optional mail, job or subject and a short note; of the children, only
-- the link «Per chi» and the teachers (name, subject, phone: D1). Never an address, never
-- health data, no health category. Free texts are never written to logs, errors, analytics
-- or URLs: the messages of the triggers never contain the values.

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  -- Set by the database: the household of the caller.
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  -- As written by the user («Idraulico Rossi», «Maestra Silvia»): the app adds no title.
  name text not null,
  category public.contact_category not null,
  -- The job or, for a teacher, the subject («calcio», «Italiano»).
  role text,
  -- As written by the user; the page builds the tel: link from it. Required for every
  -- contact that is not a teacher («manca il numero» only for teachers, cc1-19).
  phone text,
  email text,
  -- «Per chi»: a child of the same household, null = «Tutta la casa». Required for a teacher.
  for_member_id uuid,
  -- Always 'child': part of the composite foreign key, never sent by the app.
  for_member_kind public.member_kind not null default 'child',
  -- Not null = a teacher of for_member_id, shown in the profile at this place (1 … 5).
  -- Written only through save_child_profile() or the view public.child_teachers.
  teacher_order smallint,
  note text,
  -- Set by the database: the adult who added the contact («Aggiunto da Marco»).
  created_by_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Only a child of the same household (never an adult, a pet or a member of another
  -- household). When the child is removed the link becomes null, «Tutta la casa»; his
  -- teachers are deleted before by the trigger household_members_delete_teachers.
  constraint contacts_for_member_fkey foreign key (for_member_id, household_id, for_member_kind)
    references public.household_members (id, household_id, kind) on delete set null (for_member_id),
  constraint contacts_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  -- One teacher per place of a child: with places 1 … 5 a child never has more than five
  -- teachers. Deferrable so that save_child_profile() can move the teachers to their new
  -- places in one transaction (checked again before it returns); immediate for every other
  -- statement. Also the index of the child (leading column for_member_id), used by the
  -- composite foreign key, the view and the cascade of a removed child.
  constraint contacts_teacher_order_key unique (for_member_id, teacher_order)
    deferrable initially immediate,
  constraint contacts_for_member_kind_child check (for_member_kind = 'child'),
  constraint contacts_teacher_order_range check (teacher_order between 1 and 5),
  -- A teacher is always of a child, in «Scuola e sport», and may have no phone.
  constraint contacts_teacher_has_child check (teacher_order is null or for_member_id is not null),
  constraint contacts_teacher_category check (teacher_order is null or category = 'school_sports'),
  constraint contacts_phone_required check (teacher_order is not null or phone is not null),

  -- Stored normalised: no leading/trailing whitespace, inner whitespace runs become one space.
  constraint contacts_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint contacts_name_length check (char_length(name) between 1 and 60),
  -- The rule of the teachers before #529 (child_teachers.name).
  constraint contacts_teacher_name_length check (teacher_order is null or char_length(name) <= 40),
  constraint contacts_role_normalized check (role = btrim(regexp_replace(role, '\s+', ' ', 'g'))),
  constraint contacts_role_length check (char_length(role) between 1 and 40),
  -- Same rules as child_teachers.phone and pet_profiles.vet_phone.
  constraint contacts_phone_normalized check (phone = btrim(regexp_replace(phone, '\s+', ' ', 'g'))),
  constraint contacts_phone_length check (char_length(phone) between 1 and 20),
  -- Only digits, spaces, «.», «-», «/», «(», «)» and a leading «+».
  constraint contacts_phone_characters check (phone ~ '^\+?[0-9 ./()-]+$'),
  -- From 6 to 15 digits in all.
  constraint contacts_phone_digits check (
    char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 6 and 15
  ),
  -- Lower case, without spaces, a minimal shape (something@something.something).
  constraint contacts_email_normalized check (email = lower(email) and email !~ '\s'),
  constraint contacts_email_length check (char_length(email) between 1 and 254),
  constraint contacts_email_format check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint contacts_note_normalized check (note = btrim(regexp_replace(note, '\s+', ' ', 'g'))),
  constraint contacts_note_length check (char_length(note) between 1 and 200)
);

-- The list of the page by category; leading column household_id: also the index of the
-- foreign key towards households (cascade) and of the RLS policies.
create index contacts_household_id_category_idx on public.contacts (household_id, category);
-- Foreign key of the author (set null when the adult leaves).
create index contacts_created_by_member_id_idx on public.contacts (created_by_member_id);
-- for_member_id is indexed by contacts_teacher_order_key (leading column).

alter table public.contacts enable row level security;

-- Nothing for the API roles until the contacts_policies_and_grants migration (the default
-- privileges of the schema would give them everything).
revoke all on table public.contacts from anon, authenticated;
