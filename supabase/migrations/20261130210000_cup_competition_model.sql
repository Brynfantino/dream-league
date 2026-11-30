-- Cup competition model for Cup Centre / Cup History / platform cup weekends.
-- Rules: PRD §11 + random draw after a level replay (points and goals).
-- Existing cup_ties archive rows remain valid; new columns are nullable.

-- ---------------------------------------------------------------------------
-- cup_competitions — one row per season competition (DL Cup, BFL, …)
-- ---------------------------------------------------------------------------

create table public.cup_competitions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  competition_key text not null,
  name text not null,
  status text not null default 'draft'
    check (status in ('draft', 'draw_ready', 'in_progress', 'complete')),
  winner_team_id uuid references public.teams (id) on delete set null,
  winner_external_name text,
  created_at timestamptz not null default now(),
  constraint cup_competitions_season_key unique (season_id, competition_key)
);

comment on table public.cup_competitions is
  'Season cup/BFL competition. Created with the season; official draw is a platform admin event.';
comment on column public.cup_competitions.competition_key is
  'dream_league_cup | bfl_challenge (matches cup_ties.competition)';

-- ---------------------------------------------------------------------------
-- cup_weekends — competition scoring windows (synced from platform calendar)
-- ---------------------------------------------------------------------------

create table public.cup_weekends (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.cup_competitions (id) on delete cascade,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  constraint cup_weekends_order unique (competition_id, sort_order),
  constraint cup_weekends_range check (ends_on >= starts_on)
);

comment on table public.cup_weekends is
  'Ordered cup weekends. Generate Draw assigns primary rounds to these windows; replays use the following weekend.';

create index cup_weekends_competition_idx
  on public.cup_weekends (competition_id, sort_order);

-- ---------------------------------------------------------------------------
-- cup_entrants — teams (or external labels) in the draw
-- ---------------------------------------------------------------------------

create table public.cup_entrants (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.cup_competitions (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  external_name text,
  seed_order integer not null,
  created_at timestamptz not null default now(),
  constraint cup_entrants_identity check (
    team_id is not null
    or (external_name is not null and length(trim(external_name)) > 0)
  ),
  constraint cup_entrants_seed unique (competition_id, seed_order)
);

comment on table public.cup_entrants is
  '2–16 entrants for Generate Draw. External names support BFL opponents.';

create index cup_entrants_competition_idx
  on public.cup_entrants (competition_id);

-- ---------------------------------------------------------------------------
-- Extend cup_ties for bracket graph, weekends, scoring detail, reasons
-- ---------------------------------------------------------------------------

alter table public.cup_ties
  add column if not exists competition_id uuid
    references public.cup_competitions (id) on delete set null;

alter table public.cup_ties
  add column if not exists weekend_id uuid
    references public.cup_weekends (id) on delete set null;

alter table public.cup_ties
  add column if not exists round_key text;

alter table public.cup_ties
  add column if not exists round_order integer;

alter table public.cup_ties
  add column if not exists bracket_slot integer;

alter table public.cup_ties
  add column if not exists status text not null default 'scheduled'
    check (status in (
      'scheduled',
      'bye',
      'in_progress',
      'played',
      'replay_needed',
      'complete'
    ));

alter table public.cup_ties
  add column if not exists is_replay boolean not null default false;

alter table public.cup_ties
  add column if not exists replay_of_tie_id uuid
    references public.cup_ties (id) on delete set null;

alter table public.cup_ties
  add column if not exists feeds_into_tie_id uuid
    references public.cup_ties (id) on delete set null;

alter table public.cup_ties
  add column if not exists feeds_into_side text
    check (feeds_into_side is null or feeds_into_side in ('home', 'away'));

alter table public.cup_ties
  add column if not exists home_gf integer;

alter table public.cup_ties
  add column if not exists away_gf integer;

alter table public.cup_ties
  add column if not exists home_ga integer;

alter table public.cup_ties
  add column if not exists away_ga integer;

alter table public.cup_ties
  add column if not exists winner_side text
    check (winner_side is null or winner_side in ('home', 'away'));

-- How the winner advanced — required for UI + historical reference.
alter table public.cup_ties
  add column if not exists advancement_reason text
    check (
      advancement_reason is null
      or advancement_reason in (
        'bye',
        'weekend_score',
        'goals_scored',
        'random_draw'
      )
    );

comment on column public.cup_ties.home_score is
  'Weekend net points (GF−GA). Prefer deriving from home_gf/home_ga when present.';
comment on column public.cup_ties.advancement_reason is
  'Why the winner progressed: bye | weekend_score | goals_scored | random_draw (after level replay).';
comment on column public.cup_ties.is_replay is
  'True when this fixture is a replay of a prior level tie. A still-level replay resolves by random_draw.';

create index if not exists cup_ties_competition_id_idx
  on public.cup_ties (competition_id);

create index if not exists cup_ties_weekend_id_idx
  on public.cup_ties (weekend_id);

create index if not exists cup_ties_feeds_into_idx
  on public.cup_ties (feeds_into_tie_id);

-- Byes: one side may be empty (BYE marker on the other via name, or single filled side).
alter table public.cup_ties
  drop constraint if exists cup_ties_side_identity;

alter table public.cup_ties
  add constraint cup_ties_side_identity check (
    status = 'bye'
    or (
      (home_team_id is not null or (home_name is not null and length(trim(home_name)) > 0))
      and
      (away_team_id is not null or (away_name is not null and length(trim(away_name)) > 0))
    )
  );

-- ---------------------------------------------------------------------------
-- RLS + grants (match existing cup_ties pattern)
-- ---------------------------------------------------------------------------

alter table public.cup_competitions enable row level security;
alter table public.cup_weekends enable row level security;
alter table public.cup_entrants enable row level security;

create policy "cup_competitions_public_read"
  on public.cup_competitions for select
  to anon, authenticated
  using (true);

create policy "cup_competitions_commissioner_insert"
  on public.cup_competitions for insert
  to authenticated
  with check (public.is_commissioner());

create policy "cup_competitions_commissioner_update"
  on public.cup_competitions for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "cup_competitions_commissioner_delete"
  on public.cup_competitions for delete
  to authenticated
  using (public.is_commissioner());

create policy "cup_weekends_public_read"
  on public.cup_weekends for select
  to anon, authenticated
  using (true);

create policy "cup_weekends_commissioner_insert"
  on public.cup_weekends for insert
  to authenticated
  with check (public.is_commissioner());

create policy "cup_weekends_commissioner_update"
  on public.cup_weekends for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "cup_weekends_commissioner_delete"
  on public.cup_weekends for delete
  to authenticated
  using (public.is_commissioner());

create policy "cup_entrants_public_read"
  on public.cup_entrants for select
  to anon, authenticated
  using (true);

create policy "cup_entrants_commissioner_insert"
  on public.cup_entrants for insert
  to authenticated
  with check (public.is_commissioner());

create policy "cup_entrants_commissioner_update"
  on public.cup_entrants for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "cup_entrants_commissioner_delete"
  on public.cup_entrants for delete
  to authenticated
  using (public.is_commissioner());

grant select on table public.cup_competitions to anon, authenticated;
grant select on table public.cup_weekends to anon, authenticated;
grant select on table public.cup_entrants to anon, authenticated;
