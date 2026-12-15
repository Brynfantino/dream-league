import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { AccessDenied } from "@/components/auth/access-denied";
import {
  ManageManagersPanel,
  type LinkableProfile,
  type ManagerSeatRow,
} from "@/components/commissioner/manage-managers-panel";
import { canAccessCommissionerConsole } from "@/lib/auth/roles";
import { loadActiveSeasonForLeagueSlug } from "@/lib/league/active-season";
import { leaguePath } from "@/lib/league/paths";
import { assertLeagueSlugAccess } from "@/lib/supabase/assert-season-ledger-access";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

type CommissionerConsolePageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function CommissionerConsolePage({
  params,
}: CommissionerConsolePageProps) {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Commissioner Console
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          League operations hub (PRD §13). Cup competition structure — including
          weekend dates — is owned by Platform Administration. Commissioners
          participate within that structure.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading commissioner tools…</p>
        }
      >
        <CommissionerConsoleContent params={params} />
      </Suspense>
    </div>
  );
}

async function CommissionerConsoleContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  await connection();
  const { leagueSlug } = await params;

  const session = await getSessionUser();
  const profile = session ? await getCurrentProfile() : null;
  if (!session || !canAccessCommissionerConsole(profile?.role)) {
    return (
      <AccessDenied message="Commissioner Console is limited to commissioners and platform admins. Sign in with the right account, or ask a platform admin to promote you." />
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return (
      <p className="border-l-4 border-pitch-300 py-2 pl-3 text-sm text-pitch-700">
        {SUPABASE_UNCONFIGURED_HINT}
      </p>
    );
  }

  const leagueAccess = await assertLeagueSlugAccess(supabase, {
    userId: session.id,
    role: profile!.role,
    leagueSlug,
  });
  if (!leagueAccess.ok) {
    return (
      <AccessDenied message="Commissioner Console is limited to owners of this league. Switch franchise community, or ask a platform admin to grant ownership." />
    );
  }

  const season = await loadActiveSeasonForLeagueSlug(supabase, leagueSlug);

  let seats: ManagerSeatRow[] = [];
  let profiles: LinkableProfile[] = [];
  let loadNote: string | null = null;

  if (!season) {
    loadNote = "No active season found.";
  } else {
    const [teamsRes, profilesRes] = await Promise.all([
      supabase
        .from("teams")
        .select("id, name")
        .eq("season_id", season.id)
        .order("name"),
      supabase
        .from("profiles")
        .select("id, display_name, role")
        .order("display_name"),
    ]);

    if (profilesRes.error) {
      loadNote = profilesRes.error.message;
    } else {
      profiles = (profilesRes.data ?? []).map((row) => ({
        id: String(row.id),
        displayName: (row.display_name as string | null) ?? null,
        role: row.role as UserRole,
      }));
    }

    if (teamsRes.error) {
      loadNote = loadNote ?? teamsRes.error.message;
    } else {
      const teams = (teamsRes.data ?? []) as { id: string; name: string }[];
      const teamIds = teams.map((team) => team.id);
      const teamNameById = new Map(teams.map((team) => [team.id, team.name]));
      const profileById = new Map(
        profiles.map((profile) => [profile.id, profile]),
      );

      if (teamIds.length === 0) {
        loadNote = loadNote ?? "No teams in the active season.";
      } else {
        const managersRes = await supabase
          .from("team_managers")
          .select("id, display_name, profile_id, team_id")
          .in("team_id", teamIds)
          .order("display_name");

        if (managersRes.error) {
          loadNote = loadNote ?? managersRes.error.message;
        } else {
          seats = (managersRes.data ?? []).map((row) => {
            const profileId = row.profile_id ? String(row.profile_id) : null;
            const linked = profileId ? profileById.get(profileId) : null;
            return {
              id: String(row.id),
              displayName: String(row.display_name),
              teamId: String(row.team_id),
              teamName: teamNameById.get(String(row.team_id)) ?? "Unknown team",
              profileId,
              profileDisplayName: linked?.displayName ?? null,
              profileRole: linked?.role ?? null,
            };
          });
          seats.sort((a, b) =>
            a.teamName === b.teamName
              ? a.displayName.localeCompare(b.displayName)
              : a.teamName.localeCompare(b.teamName),
          );
        }
      }
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950">
          Manage managers
        </h2>
        <p className="max-w-2xl text-sm text-pitch-700">
          Link signed-up profiles to franchise manager seats for{" "}
          {season?.name ?? "the active season"}. Visitors become managers when
          linked. Unlinking clears the seat and returns solo managers to
          visitor.
        </p>
        {loadNote ? (
          <p className="text-sm text-pitch-700">{loadNote}</p>
        ) : (
          <ManageManagersPanel seats={seats} profiles={profiles} />
        )}
      </section>

      <ul className="space-y-3 text-sm text-pitch-800">
        <li className="border-l-4 border-pitch-300 py-2 pl-3 text-pitch-600">
          Pending Transfers — stub
        </li>
        <li className="border-l-4 border-pitch-300 py-2 pl-3 text-pitch-600">
          Goal Updates — stub
        </li>
        <li className="border-l-4 border-pitch-300 py-2 pl-3 text-pitch-600">
          Goalkeeper Updates — stub
        </li>
        <li className="border-l-4 border-pitch-600 py-3 pl-3">
          <p className="font-medium text-pitch-950">Cup Centre</p>
          <p className="mt-1 text-pitch-700">
            View the living bracket after the official draw. Cup weekends and
            Conduct Official Cup Draw live under{" "}
            <Link
              href="/platform-administration"
              className="font-medium text-pitch-950 underline underline-offset-2 hover:text-pitch-800"
            >
              Platform Administration
            </Link>
            . Commissioners cannot configure weekends or conduct the draw.
          </p>
          <Link
            href={leaguePath(leagueSlug, "/cup-centre")}
            className="mt-3 inline-block rounded-sm border border-pitch-800 bg-pitch-900 px-3 py-1.5 text-[#f3e2c0] hover:bg-pitch-800"
          >
            Open Cup Centre
          </Link>
        </li>
        <li className="border-l-4 border-pitch-300 py-2 pl-3 text-pitch-600">
          Season Administration — stub
        </li>
      </ul>
    </div>
  );
}
