import { Suspense } from "react";
import { connection } from "next/server";

import { AccessDenied } from "@/components/auth/access-denied";
import { PlatformCupWeekendsPanel } from "@/components/platform/platform-cup-weekends-panel";
import { PlatformOfficialDrawPanel } from "@/components/platform/platform-official-draw-panel";
import { canAccessPlatformAdministration } from "@/lib/auth/roles";
import { loadActiveSeasonForLeagueSlug } from "@/lib/league/active-season";
import { planFirstRound, planRounds } from "@/lib/league/cup-engine";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default function PlatformAdministrationPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Platform Administration
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Competition structure for Dream League. Configure cup weekends and
          conduct the official cup draw. Commissioners administer their league
          within this structure.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading platform controls…</p>
        }
      >
        <PlatformAdministrationContent />
      </Suspense>
    </div>
  );
}

async function PlatformAdministrationContent() {
  await connection();

  const session = await getSessionUser();
  const profile = session ? await getCurrentProfile() : null;
  if (!canAccessPlatformAdministration(profile?.role)) {
    return (
      <AccessDenied message="Platform Administration is limited to platform admins. Cup weekends and the official draw stay under that role." />
    );
  }

  const supabase = await createClient();

  let seasonName = "Active season";
  let weekends: {
    id: string;
    label: string;
    starts_on: string;
    ends_on: string;
    sort_order: number;
  }[] = [];
  let entrantCount = 0;
  let plannedRounds: string[] = [];
  let plannedByeCount = 0;
  let drawConductedAt: string | null = null;
  let drawConductedByLabel: string | null = null;
  let loadNote: string | null = null;

  if (!supabase) {
    loadNote =
      "Supabase is not connected. Add SUPABASE_URL and SUPABASE_ANON_KEY app secrets, then republish.";
  } else {
    const season = await loadActiveSeasonForLeagueSlug(
      supabase,
      DEFAULT_LEAGUE_SLUG,
    );
    if (season) {
      seasonName = season.name;

      const [weekendsRes, teamsRes, competitionRes] = await Promise.all([
        supabase
          .from("platform_cup_weekends")
          .select("id, label, starts_on, ends_on, sort_order")
          .eq("season_id", season.id)
          .order("sort_order"),
        supabase.from("teams").select("id").eq("season_id", season.id),
        supabase
          .from("cup_competitions")
          .select("id, status, draw_conducted_at, draw_conducted_by")
          .eq("season_id", season.id)
          .eq("competition_key", "dream_league_cup")
          .maybeSingle(),
      ]);

      if (weekendsRes.error) {
        loadNote = `Could not load platform cup weekends: ${weekendsRes.error.message}`;
      } else {
        weekends = (weekendsRes.data ?? []) as typeof weekends;
      }

      entrantCount = (teamsRes.data ?? []).length;
      if (entrantCount >= 2 && entrantCount <= 16) {
        try {
          plannedRounds = planRounds(entrantCount).map((r) => r.round_name);
          plannedByeCount = planFirstRound(entrantCount).bye_count;
        } catch {
          plannedRounds = [];
          plannedByeCount = 0;
        }
      }

      const competition = competitionRes.data as {
        id: string;
        status: string;
        draw_conducted_at: string | null;
        draw_conducted_by: string | null;
      } | null;

      if (competition?.draw_conducted_at) {
        drawConductedAt = competition.draw_conducted_at;
        if (competition.draw_conducted_by) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("display_name")
            .eq("id", competition.draw_conducted_by)
            .maybeSingle();
          const name = (profile as { display_name: string | null } | null)
            ?.display_name;
          drawConductedByLabel = name?.trim() || "Platform Administrator";
        } else {
          drawConductedByLabel = "Platform Administrator";
        }
      }
    } else {
      loadNote = "No active season found.";
    }
  }

  let blockedReason: string | null = null;
  let canConduct = false;
  if (!drawConductedAt) {
    if (weekends.length === 0) {
      blockedReason = "Configure cup weekends first.";
    } else if (entrantCount < 2 || entrantCount > 16) {
      blockedReason = `Need 2–16 active franchises (currently ${entrantCount}).`;
    } else {
      canConduct = true;
    }
  }

  return (
    <>
      {loadNote ? (
        <p className="rounded-sm border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {loadNote}
        </p>
      ) : null}

      <PlatformCupWeekendsPanel
        seasonName={seasonName}
        initialWeekends={weekends}
      />

      <PlatformOfficialDrawPanel
        seasonName={seasonName}
        entrantCount={entrantCount}
        plannedRounds={plannedRounds}
        plannedByeCount={plannedByeCount}
        weekendCount={weekends.length}
        drawConductedAt={drawConductedAt}
        drawConductedByLabel={drawConductedByLabel}
        canConduct={canConduct}
        blockedReason={blockedReason}
      />
    </>
  );
}
