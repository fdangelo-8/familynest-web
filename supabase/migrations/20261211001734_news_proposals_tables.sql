-- Issue #516 (DB-7 «Novità» and «Proposte»), point 2: the tables.
--
-- No household_id on the releases and on the proposals: the releases are ours (written only
-- by a migration or by the team from Supabase), the proposals are shared between households
-- (decision D10 of Francesco, 10/12/2026): after the reading of the team, every adult with an
-- account of a household sees them, without the name of the author and without his
-- household, with anonymous votes. The tables of the preview that are about a household have
-- household_id.
--
-- - public.feature_proposals: one proposal of an adult with an account. author_user_id is
--   never returned to the app. It becomes null when the account is deleted (any way the row
--   of auth.users goes): the trigger of the functions migration deletes the proposal that is
--   not 'released' (with steps, notes and every vote), and of a 'released' one keeps only
--   title, area, status, dates and steps (body emptied, thank_by_name off).
--   thank_by_name: the author agrees that his CURRENT name (household_members.name) is shown
--   in the Novità when the proposal arrives. Off when sent, changed only by the author with
--   set_proposal_thanks(), in every state; thank_by_name_changed_at is the proof of the
--   consent (opinion of legale-privacy, art. 7.1 GDPR).
--   published_at: not null = visible to the other adults (D10, condition c). Set by the
--   trigger when the team moves a 'received' proposal to a state other than 'not_now'; the
--   team can set it back to null to withdraw it after a report.
-- - public.feature_proposal_votes: one vote per adult with an account and proposal. Never
--   returned with the voter: only the count and the vote of the caller.
-- - public.feature_proposal_steps: the history shown in the detail, written by
--   submit_proposal() ('received') and by the trigger when the team changes the status; the
--   team adds the note to the step from Supabase.
-- - public.app_releases, public.app_release_highlights: the releases of the Novità and the
--   1 to 3 highlights of a major release (the sheet). Readable directly by every signed-in
--   user once published, without the column proposal_id (policies migration).
-- - public.user_news_states: per account, when the Novità were last opened and which sheet
--   was shown. Written only by mark_news_opened() and mark_news_sheet_shown().
-- - public.household_preview_groups: one row = the household is in the preview group.
-- - public.preview_features: the features in preview (ours, written by the team).
-- - public.preview_feedback: the answer of an adult to a feature in preview. It stays when
--   the household leaves the group (B6 CA-29); it goes with the member.
--
-- Stored personal data (privacy skill, opinion of legale-privacy on #565): the texts of a
-- proposal written by the adult (title, description), his vote, his choice about the name,
-- his answers to the preview, when he opened the Novità. No data of children: the form says
-- what not to write and the team moderates before publishing; the database does not read the
-- texts. The texts of the proposals never enter the repository (no seed, no data migration).
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants are
-- in the news_proposals_policies_and_grants migration: until then RLS denies every row and
-- the privileges given by default to anon and authenticated are revoked below. service_role
-- keeps them, as on every other table of public: the tests of B5 and B6 prepare and remove
-- their releases, proposals and features in preview with the administrative key (review of
-- PR #746, CA-6 updated in #516).

-- ---------------------------------------------------------------------------
-- feature_proposals
-- ---------------------------------------------------------------------------
create table public.feature_proposals (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid references auth.users (id) on delete set null,
  title text not null,
  body text not null default '',
  area public.proposal_area,
  status public.proposal_status not null default 'received',
  planned_month date,
  thank_by_name boolean not null default false,
  thank_by_name_changed_at timestamptz,
  -- The p_client_request_id of the submit_proposal() that made the proposal (a random uuid of
  -- the app, not personal data): the same request again gives the saved proposal.
  client_request_id uuid,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  released_at timestamptz,
  updated_at timestamptz not null default now(),

  constraint feature_proposals_title_trimmed check (title = btrim(title, E' \t\r\n')),
  constraint feature_proposals_title_length check (char_length(title) between 1 and 80),
  constraint feature_proposals_body_trimmed check (body = btrim(body, E' \t\r\n')),
  constraint feature_proposals_body_length check (char_length(body) <= 500),
  constraint feature_proposals_planned_month_first_day check (
    planned_month is null or extract(day from planned_month) = 1
  ),
  constraint feature_proposals_received_unpublished check (status <> 'received' or published_at is null),
  constraint feature_proposals_released_at check (status <> 'released' or released_at is not null),
  constraint feature_proposals_without_author check (
    author_user_id is not null or (status = 'released' and body = '' and not thank_by_name)
  )
);

create index feature_proposals_author_status_idx on public.feature_proposals (author_user_id, status);
create index feature_proposals_status_published_idx on public.feature_proposals (status, published_at);
create unique index feature_proposals_client_request_key
  on public.feature_proposals (author_user_id, client_request_id)
  where client_request_id is not null;

alter table public.feature_proposals enable row level security;

revoke all on table public.feature_proposals from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- feature_proposal_votes
-- ---------------------------------------------------------------------------
create table public.feature_proposal_votes (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.feature_proposals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),

  -- One vote per adult with an account. proposal_id leads: it is the index of the foreign key.
  constraint feature_proposal_votes_proposal_user_key unique (proposal_id, user_id)
);

create index feature_proposal_votes_user_id_idx on public.feature_proposal_votes (user_id);

alter table public.feature_proposal_votes enable row level security;

revoke all on table public.feature_proposal_votes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- feature_proposal_steps
-- ---------------------------------------------------------------------------
create table public.feature_proposal_steps (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.feature_proposals (id) on delete cascade,
  status public.proposal_status not null,
  happened_on date not null,
  team_note text,
  created_at timestamptz not null default now(),

  constraint feature_proposal_steps_team_note_trimmed check (
    team_note is null or team_note = btrim(team_note, E' \t\r\n')
  ),
  constraint feature_proposal_steps_team_note_length check (
    team_note is null or char_length(team_note) between 1 and 300
  )
);

create index feature_proposal_steps_proposal_happened_idx
  on public.feature_proposal_steps (proposal_id, happened_on);

alter table public.feature_proposal_steps enable row level security;

revoke all on table public.feature_proposal_steps from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- app_releases
-- ---------------------------------------------------------------------------
create table public.app_releases (
  id uuid primary key default gen_random_uuid(),
  published_at timestamptz not null,
  kind public.release_kind not null,
  title text not null,
  body text not null,
  headline text not null,
  try_path text,
  proposal_id uuid references public.feature_proposals (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint app_releases_title_trimmed check (title = btrim(title, E' \t\r\n')),
  constraint app_releases_title_length check (char_length(title) between 1 and 60),
  constraint app_releases_body_trimmed check (body = btrim(body, E' \t\r\n')),
  constraint app_releases_body_length check (char_length(body) between 1 and 200),
  constraint app_releases_headline_trimmed check (headline = btrim(headline, E' \t\r\n')),
  constraint app_releases_headline_length check (char_length(headline) between 1 and 40),
  -- A path of the app: it starts with one «/», no «?», «#» or spaces, at most 100 characters.
  constraint app_releases_try_path_valid check (
    try_path is null
    or (
      char_length(try_path) <= 100
      and left(try_path, 1) = '/'
      and left(try_path, 2) <> '//'
      and try_path !~ '[?#[:space:]]'
    )
  )
);

create index app_releases_published_at_idx on public.app_releases (published_at desc);
create index app_releases_proposal_id_idx on public.app_releases (proposal_id) where proposal_id is not null;

alter table public.app_releases enable row level security;

revoke all on table public.app_releases from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- app_release_highlights
-- ---------------------------------------------------------------------------
create table public.app_release_highlights (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references public.app_releases (id) on delete cascade,
  position smallint not null,
  icon text not null,
  title text not null,
  line text not null,
  proposal_id uuid references public.feature_proposals (id) on delete set null,
  credit_topic text,
  created_at timestamptz not null default now(),

  -- release_id leads: it is the index of the foreign key.
  constraint app_release_highlights_release_position_key unique (release_id, position),
  constraint app_release_highlights_position_range check (position between 1 and 3),
  -- The 18 icons of the graphic specification of B5 (564-novita-grafica.md §5.3).
  constraint app_release_highlights_icon_valid check (
    icon in (
      'paw-print', 'chef-hat', 'calendar-days', 'calendar', 'sun', 'house', 'shopping-cart',
      'hourglass', 'megaphone', 'square-check', 'gift', 'car', 'users', 'bell', 'sparkles',
      'palette', 'layout-grid', 'search'
    )
  ),
  constraint app_release_highlights_title_trimmed check (title = btrim(title, E' \t\r\n')),
  constraint app_release_highlights_title_length check (char_length(title) between 1 and 40),
  constraint app_release_highlights_line_trimmed check (line = btrim(line, E' \t\r\n')),
  constraint app_release_highlights_line_length check (char_length(line) between 1 and 90),
  constraint app_release_highlights_credit_topic_trimmed check (
    credit_topic is null or credit_topic = btrim(credit_topic, E' \t\r\n')
  ),
  constraint app_release_highlights_credit_topic_length check (
    credit_topic is null or char_length(credit_topic) between 1 and 40
  ),
  -- With a proposal there is a topic; not the opposite: when the proposal goes (set null)
  -- the topic stays and the credit becomes 'none'.
  constraint app_release_highlights_credit_topic_with_proposal check (
    proposal_id is null or credit_topic is not null
  )
);

create index app_release_highlights_proposal_id_idx
  on public.app_release_highlights (proposal_id) where proposal_id is not null;

alter table public.app_release_highlights enable row level security;

revoke all on table public.app_release_highlights from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- user_news_states
-- ---------------------------------------------------------------------------
create table public.user_news_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Null = never opened: the creation of the account counts (auth.users.created_at).
  last_opened_at timestamptz,
  last_sheet_release_id uuid references public.app_releases (id) on delete set null,
  sheet_shown_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint user_news_states_user_id_key unique (user_id)
);

create index user_news_states_last_sheet_release_id_idx
  on public.user_news_states (last_sheet_release_id) where last_sheet_release_id is not null;

create trigger user_news_states_set_updated_at
  before update on public.user_news_states
  for each row execute function public.set_updated_at();

alter table public.user_news_states enable row level security;

revoke all on table public.user_news_states from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- household_preview_groups
-- ---------------------------------------------------------------------------
create table public.household_preview_groups (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  enabled_by_member_id uuid,
  enabled_at timestamptz not null,
  created_at timestamptz not null default now(),

  constraint household_preview_groups_household_id_key unique (household_id),
  -- Composite with household_id (as in notifications): never a member of another household.
  constraint household_preview_groups_enabled_by_fkey foreign key (enabled_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (enabled_by_member_id)
);

create index household_preview_groups_enabled_by_member_id_idx
  on public.household_preview_groups (enabled_by_member_id) where enabled_by_member_id is not null;

alter table public.household_preview_groups enable row level security;

revoke all on table public.household_preview_groups from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- preview_features
-- ---------------------------------------------------------------------------
create table public.preview_features (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  name text not null,
  spaces_href text,
  ends_on date not null,
  created_at timestamptz not null default now(),

  constraint preview_features_key_key unique (key),
  constraint preview_features_key_format check (key ~ '^[a-z0-9-]{1,40}$'),
  constraint preview_features_name_trimmed check (name = btrim(name, E' \t\r\n')),
  constraint preview_features_name_length check (char_length(name) between 1 and 40),
  -- Same rules as app_releases.try_path.
  constraint preview_features_spaces_href_valid check (
    spaces_href is null
    or (
      char_length(spaces_href) <= 100
      and left(spaces_href, 1) = '/'
      and left(spaces_href, 2) <> '//'
      and spaces_href !~ '[?#[:space:]]'
    )
  )
);

alter table public.preview_features enable row level security;

revoke all on table public.preview_features from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- preview_feedback
-- ---------------------------------------------------------------------------
-- household_id (project convention: every data of a household belongs to one) goes with the
-- member through a composite foreign key, so the answer is never of a member of another
-- household; it goes when the member or the household goes.
create table public.preview_feedback (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  feature_id uuid not null references public.preview_features (id) on delete cascade,
  answer public.preview_answer not null,
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  constraint preview_feedback_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- member_id leads: it is the index of the foreign key.
  constraint preview_feedback_member_feature_key unique (member_id, feature_id)
);

create index preview_feedback_feature_id_idx on public.preview_feedback (feature_id);
create index preview_feedback_household_id_idx on public.preview_feedback (household_id);

alter table public.preview_feedback enable row level security;

revoke all on table public.preview_feedback from public, anon, authenticated;
