-- Official cup draw is a deliberate Platform Administration event.
-- Competition + entrants are created automatically; the bracket is not.

-- Status: awaiting_draw (no bracket yet) → draw_ready after official draw.
alter table public.cup_competitions
  drop constraint if exists cup_competitions_status_check;

alter table public.cup_competitions
  add constraint cup_competitions_status_check
  check (status in (
    'draft',
    'awaiting_draw',
    'draw_ready',
    'in_progress',
    'complete'
  ));

alter table public.cup_competitions
  alter column status set default 'awaiting_draw';

update public.cup_competitions
set status = 'awaiting_draw'
where status = 'draft'
  and not exists (
    select 1 from public.cup_ties t where t.competition_id = cup_competitions.id
  );

alter table public.cup_competitions
  add column if not exists draw_conducted_at timestamptz;

alter table public.cup_competitions
  add column if not exists draw_conducted_by uuid
    references public.profiles (id) on delete set null;

comment on table public.cup_competitions is
  'Season cup competition. Created with the season; official draw is a platform admin event.';
comment on column public.cup_competitions.draw_conducted_at is
  'When the Platform Administrator conducted the official cup draw.';
comment on column public.cup_competitions.draw_conducted_by is
  'Profile id of the Platform Administrator who conducted the draw.';

-- Auto-create Dream League Cup when a season is inserted.
create or replace function public.create_season_cup_competition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.cup_competitions (
    season_id,
    competition_key,
    name,
    status
  )
  values (
    new.id,
    'dream_league_cup',
    'Dream League Cup',
    'awaiting_draw'
  )
  on conflict (season_id, competition_key) do nothing;
  return new;
end;
$$;

drop trigger if exists seasons_create_cup_competition on public.seasons;
create trigger seasons_create_cup_competition
  after insert on public.seasons
  for each row
  execute function public.create_season_cup_competition();

-- Keep eligible entrants in sync until the official draw locks the bracket.
create or replace function public.sync_cup_entrants_for_season(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_competition_id uuid;
begin
  select id into v_competition_id
  from public.cup_competitions
  where season_id = p_season_id
    and competition_key = 'dream_league_cup';

  if v_competition_id is null then
    insert into public.cup_competitions (
      season_id, competition_key, name, status
    )
    values (
      p_season_id, 'dream_league_cup', 'Dream League Cup', 'awaiting_draw'
    )
    returning id into v_competition_id;
  end if;

  -- Never rewrite entrants after the official draw.
  if exists (
    select 1 from public.cup_competitions
    where id = v_competition_id and draw_conducted_at is not null
  ) then
    return;
  end if;

  if exists (
    select 1 from public.cup_ties where competition_id = v_competition_id
  ) then
    return;
  end if;

  delete from public.cup_entrants where competition_id = v_competition_id;

  insert into public.cup_entrants (competition_id, team_id, external_name, seed_order)
  select
    v_competition_id,
    t.id,
    null,
    (row_number() over (order by t.name) - 1)::integer
  from public.teams t
  where t.season_id = p_season_id;
end;
$$;

create or replace function public.sync_cup_entrants_from_team()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season_id uuid;
begin
  v_season_id := coalesce(new.season_id, old.season_id);
  perform public.sync_cup_entrants_for_season(v_season_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists teams_sync_cup_entrants on public.teams;
create trigger teams_sync_cup_entrants
  after insert or update of season_id, name or delete on public.teams
  for each row
  execute function public.sync_cup_entrants_from_team();

-- Backfill competitions + entrants for existing seasons (pre-draw only).
insert into public.cup_competitions (season_id, competition_key, name, status)
select s.id, 'dream_league_cup', 'Dream League Cup', 'awaiting_draw'
from public.seasons s
on conflict (season_id, competition_key) do nothing;

do $$
declare
  r record;
begin
  for r in
    select id as season_id from public.seasons
  loop
    perform public.sync_cup_entrants_for_season(r.season_id);
  end loop;
end;
$$;
