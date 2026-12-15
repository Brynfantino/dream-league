-- Multi-league foundation (platform governance Phase 3).
-- Leagues are communities; seasons belong to a league; Platform Admin stays global.
-- Backfills the existing single competition as slug `dream-league`.

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  name text not null,
  created_at timestamptz not null default now(),
  constraint leagues_slug_format
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint leagues_slug_unique unique (slug)
);

create table public.league_owners (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (league_id, profile_id)
);

create index league_owners_profile_idx
  on public.league_owners (profile_id);

alter table public.seasons
  add column if not exists league_id uuid references public.leagues (id);

insert into public.leagues (slug, name)
values ('dream-league', 'Dream League')
on conflict (slug) do nothing;

update public.seasons
set league_id = (select id from public.leagues where slug = 'dream-league')
where league_id is null;

alter table public.seasons
  alter column league_id set not null;

drop index if exists public.seasons_one_active_idx;

create unique index seasons_one_active_per_league_idx
  on public.seasons (league_id)
  where is_active = true;

create or replace function public.is_league_owner(p_league_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.league_owners
    where league_id = p_league_id
      and profile_id = auth.uid()
  )
  or public.is_platform_admin();
$$;

alter table public.leagues enable row level security;
alter table public.league_owners enable row level security;

create policy leagues_public_read
  on public.leagues
  for select
  using (true);

create policy league_owners_public_read
  on public.league_owners
  for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.is_platform_admin()
  );

create policy leagues_platform_write
  on public.leagues
  for all
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy league_owners_platform_or_owner_write
  on public.league_owners
  for all
  using (public.is_platform_admin() or public.is_league_owner(league_id))
  with check (public.is_platform_admin() or public.is_league_owner(league_id));

grant select on public.leagues to anon, authenticated;
grant select on public.league_owners to anon, authenticated;
grant all on public.leagues to service_role;
grant all on public.league_owners to service_role;

comment on table public.leagues is
  'League communities. Game rules stay platform-wide; League Owners manage people.';
comment on table public.league_owners is
  'League Owner membership (governance). Transitional alongside profiles.role = commissioner.';
comment on column public.seasons.league_id is
  'Each season belongs to exactly one league; at most one active season per league.';
