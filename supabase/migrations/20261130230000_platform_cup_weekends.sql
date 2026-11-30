-- Platform-level cup weekend calendar (not commissioner-managed).
-- Cup Centre consumes these for the active season; draw copies them onto
-- the season competition when it auto-generates.

alter type public.user_role add value if not exists 'platform_admin';

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'platform_admin'
  );
$$;

create table public.platform_cup_weekends (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  constraint platform_cup_weekends_order unique (season_id, sort_order),
  constraint platform_cup_weekends_range check (ends_on >= starts_on)
);

comment on table public.platform_cup_weekends is
  'Platform Administration cup weekend calendar per season. Commissioners do not edit these.';

create index platform_cup_weekends_season_idx
  on public.platform_cup_weekends (season_id, sort_order);

alter table public.platform_cup_weekends enable row level security;

create policy "platform_cup_weekends_public_read"
  on public.platform_cup_weekends for select
  to anon, authenticated
  using (true);

create policy "platform_cup_weekends_admin_insert"
  on public.platform_cup_weekends for insert
  to authenticated
  with check (public.is_platform_admin());

create policy "platform_cup_weekends_admin_update"
  on public.platform_cup_weekends for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "platform_cup_weekends_admin_delete"
  on public.platform_cup_weekends for delete
  to authenticated
  using (public.is_platform_admin());

grant select on table public.platform_cup_weekends to anon, authenticated;
grant insert, update, delete on table public.platform_cup_weekends to authenticated;

-- Platform Administration may write cup structure (draw sync from global weekends).
-- Commissioners retain write for operational participation (results), not calendar ownership.

drop policy if exists "cup_competitions_commissioner_insert" on public.cup_competitions;
drop policy if exists "cup_competitions_commissioner_update" on public.cup_competitions;
drop policy if exists "cup_competitions_commissioner_delete" on public.cup_competitions;

create policy "cup_competitions_admin_insert"
  on public.cup_competitions for insert
  to authenticated
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_competitions_admin_update"
  on public.cup_competitions for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_competitions_admin_delete"
  on public.cup_competitions for delete
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "cup_weekends_commissioner_insert" on public.cup_weekends;
drop policy if exists "cup_weekends_commissioner_update" on public.cup_weekends;
drop policy if exists "cup_weekends_commissioner_delete" on public.cup_weekends;

create policy "cup_weekends_admin_insert"
  on public.cup_weekends for insert
  to authenticated
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_weekends_admin_update"
  on public.cup_weekends for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_weekends_admin_delete"
  on public.cup_weekends for delete
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "cup_entrants_commissioner_insert" on public.cup_entrants;
drop policy if exists "cup_entrants_commissioner_update" on public.cup_entrants;
drop policy if exists "cup_entrants_commissioner_delete" on public.cup_entrants;

create policy "cup_entrants_admin_insert"
  on public.cup_entrants for insert
  to authenticated
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_entrants_admin_update"
  on public.cup_entrants for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_entrants_admin_delete"
  on public.cup_entrants for delete
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "cup_ties_commissioner_insert" on public.cup_ties;
drop policy if exists "cup_ties_commissioner_update" on public.cup_ties;
drop policy if exists "cup_ties_commissioner_delete" on public.cup_ties;

create policy "cup_ties_admin_insert"
  on public.cup_ties for insert
  to authenticated
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_ties_admin_update"
  on public.cup_ties for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

create policy "cup_ties_admin_delete"
  on public.cup_ties for delete
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin());
