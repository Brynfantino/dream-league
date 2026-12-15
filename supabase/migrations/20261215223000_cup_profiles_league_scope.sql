-- Harden cup writes + profile / league_owners reads for multi-league.
-- Cup structure is Platform Administration only (matches the live console).
-- Profiles and league_owners are no longer world-readable.

-- ---------------------------------------------------------------------------
-- Cup tables: platform admin only (idempotent re-apply for existing DBs)
-- ---------------------------------------------------------------------------

drop policy if exists "cup_competitions_admin_insert" on public.cup_competitions;
drop policy if exists "cup_competitions_admin_update" on public.cup_competitions;
drop policy if exists "cup_competitions_admin_delete" on public.cup_competitions;
drop policy if exists "cup_competitions_commissioner_insert" on public.cup_competitions;
drop policy if exists "cup_competitions_commissioner_update" on public.cup_competitions;
drop policy if exists "cup_competitions_commissioner_delete" on public.cup_competitions;

create policy "cup_competitions_admin_insert"
  on public.cup_competitions for insert
  to authenticated
  with check (public.is_platform_admin());

create policy "cup_competitions_admin_update"
  on public.cup_competitions for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "cup_competitions_admin_delete"
  on public.cup_competitions for delete
  to authenticated
  using (public.is_platform_admin());

drop policy if exists "cup_weekends_admin_insert" on public.cup_weekends;
drop policy if exists "cup_weekends_admin_update" on public.cup_weekends;
drop policy if exists "cup_weekends_admin_delete" on public.cup_weekends;
drop policy if exists "cup_weekends_commissioner_insert" on public.cup_weekends;
drop policy if exists "cup_weekends_commissioner_update" on public.cup_weekends;
drop policy if exists "cup_weekends_commissioner_delete" on public.cup_weekends;

create policy "cup_weekends_admin_insert"
  on public.cup_weekends for insert
  to authenticated
  with check (public.is_platform_admin());

create policy "cup_weekends_admin_update"
  on public.cup_weekends for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "cup_weekends_admin_delete"
  on public.cup_weekends for delete
  to authenticated
  using (public.is_platform_admin());

drop policy if exists "cup_entrants_admin_insert" on public.cup_entrants;
drop policy if exists "cup_entrants_admin_update" on public.cup_entrants;
drop policy if exists "cup_entrants_admin_delete" on public.cup_entrants;
drop policy if exists "cup_entrants_commissioner_insert" on public.cup_entrants;
drop policy if exists "cup_entrants_commissioner_update" on public.cup_entrants;
drop policy if exists "cup_entrants_commissioner_delete" on public.cup_entrants;

create policy "cup_entrants_admin_insert"
  on public.cup_entrants for insert
  to authenticated
  with check (public.is_platform_admin());

create policy "cup_entrants_admin_update"
  on public.cup_entrants for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "cup_entrants_admin_delete"
  on public.cup_entrants for delete
  to authenticated
  using (public.is_platform_admin());

drop policy if exists "cup_ties_admin_insert" on public.cup_ties;
drop policy if exists "cup_ties_admin_update" on public.cup_ties;
drop policy if exists "cup_ties_admin_delete" on public.cup_ties;
drop policy if exists "cup_ties_commissioner_insert" on public.cup_ties;
drop policy if exists "cup_ties_commissioner_update" on public.cup_ties;
drop policy if exists "cup_ties_commissioner_delete" on public.cup_ties;

create policy "cup_ties_admin_insert"
  on public.cup_ties for insert
  to authenticated
  with check (public.is_platform_admin());

create policy "cup_ties_admin_update"
  on public.cup_ties for update
  to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "cup_ties_admin_delete"
  on public.cup_ties for delete
  to authenticated
  using (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Profiles: self + platform admin + league owners (not anon / world-readable)
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_public_read" on public.profiles;

create policy "profiles_self_or_league_ops_read"
  on public.profiles for select
  to authenticated
  using (
    auth.uid() = id
    or public.is_platform_admin()
    or exists (
      select 1
      from public.league_owners lo
      where lo.profile_id = auth.uid()
    )
  );

drop policy if exists "profiles_commissioner_update" on public.profiles;

create policy "profiles_league_ops_update"
  on public.profiles for update
  to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1
      from public.league_owners lo
      where lo.profile_id = auth.uid()
    )
  )
  with check (
    public.is_platform_admin()
    or exists (
      select 1
      from public.league_owners lo
      where lo.profile_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- league_owners: owners see their own rows; platform admin sees all
-- ---------------------------------------------------------------------------

drop policy if exists league_owners_public_read on public.league_owners;

create policy league_owners_self_or_admin_read
  on public.league_owners
  for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.is_platform_admin()
  );
