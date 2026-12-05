import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import {
  canAccessPlatformAdministration,
  roleDisplayName,
} from "@/lib/auth/roles";
import { getActiveFranchise } from "@/lib/league/active-franchise";
import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { getLeagueBySlug } from "@/lib/league/leagues";
import { leaguePath } from "@/lib/league/paths";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";
import type { UserRole } from "@/types/database";

// Request-time entry under Cache Components.
export const instant = false;

export default function HomePage() {
  const search = <GlobalSearchFallback />;

  return (
    <Suspense
      fallback={
        <AppShell
          sessionUser={null}
          displayName={null}
          role={null}
          league={null}
          activeFranchise={null}
          search={search}
        >
          <p className="text-sm text-pitch-700">Loading…</p>
        </AppShell>
      }
    >
      <HomeWithSession />
    </Suspense>
  );
}

async function HomeWithSession() {
  await connection();

  const sessionUser = await getSessionUser();
  const profile = sessionUser ? await getCurrentProfile() : null;
  const activeFranchise = await getActiveFranchise();
  const seats = sessionUser ? await listLinkedFranchiseSeats() : [];
  const activeLeague = activeFranchise
    ? await getLeagueBySlug(activeFranchise.leagueSlug)
    : null;
  const activeSeat = activeFranchise
    ? seats.find((seat) => seat.teamId === activeFranchise.teamId)
    : null;

  const search = <GlobalSearchFallback />;

  return (
    <AppShell
      sessionUser={sessionUser}
      displayName={profile?.display_name ?? null}
      role={profile?.role ?? null}
      league={null}
      activeFranchise={null}
      search={search}
    >
      {sessionUser ? (
        <SignedInHub
          displayName={
            profile?.display_name?.trim() ||
            sessionUser.email?.split("@")[0] ||
            "Manager"
          }
          role={profile?.role ?? "visitor"}
          seatCount={seats.length}
          activeSeatName={activeSeat?.teamName ?? null}
          activeLeagueName={activeLeague?.name ?? null}
          continueHref={
            activeFranchise
              ? leaguePath(activeFranchise.leagueSlug, "/dashboard")
              : null
          }
        />
      ) : (
        <WelcomeGuest />
      )}
    </AppShell>
  );
}

function WelcomeGuest() {
  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden border border-pitch-200 bg-gradient-to-br from-pitch-900 via-pitch-800 to-pitch-700 px-6 py-14 text-pitch-50 sm:px-10 sm:py-16">
        <div
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-pitch-600/30 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-pitch-950/40 blur-3xl"
          aria-hidden
        />
        <p className="font-display text-5xl tracking-wide text-white sm:text-6xl">
          Dream League
        </p>
        <h1 className="mt-4 max-w-2xl text-xl font-medium text-pitch-100 sm:text-2xl">
          Fantasy football leagues you run with friends — standings, squads,
          transfers, and matchday in one place.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-pitch-200 sm:text-base">
          Sign in or create an account, then pick the franchise you manage.
          League tables and tools open only after that choice, so multi-league
          managers always know which community they are in.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="rounded-md bg-white px-4 py-2.5 text-sm font-medium text-pitch-950 hover:bg-pitch-100"
          >
            Sign in
          </Link>
          <Link
            href="/login?mode=sign_up"
            className="rounded-md border border-pitch-200 px-4 py-2.5 text-sm font-medium text-white hover:bg-pitch-800"
          >
            Create account
          </Link>
        </div>
      </section>

      <section className="max-w-2xl space-y-3">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950">
          How entry works
        </h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-pitch-800">
          <li>Create an account (or sign in).</li>
          <li>Select a franchise — or create one when you are ready.</li>
          <li>Open that franchise&apos;s league site for table, team, and matchday.</li>
        </ol>
      </section>
    </div>
  );
}

function SignedInHub({
  displayName,
  role,
  seatCount,
  activeSeatName,
  activeLeagueName,
  continueHref,
}: {
  displayName: string;
  role: UserRole;
  seatCount: number;
  activeSeatName: string | null;
  activeLeagueName: string | null;
  continueHref: string | null;
}) {
  const roleLabel = roleDisplayName(role);
  const showPlatform = canAccessPlatformAdministration(role);

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="font-display text-5xl tracking-wide text-pitch-950 sm:text-6xl">
          Dream League
        </p>
        <h1 className="text-xl font-medium text-pitch-900 sm:text-2xl">
          Welcome back, {displayName}
        </h1>
        <p className="max-w-2xl text-sm text-pitch-700 sm:text-base">
          You are signed in as a <span className="font-medium">{roleLabel}</span>.
          Choose a franchise to open league features for that community.
        </p>
      </header>

      <section className="flex flex-wrap gap-3">
        <Link
          href="/select-franchise"
          className="rounded-md bg-pitch-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-pitch-800"
        >
          {seatCount > 1
            ? "Select franchise"
            : seatCount === 1
              ? "Open your franchise"
              : "My Franchises"}
        </Link>
        <Link
          href="/create-franchise"
          className="rounded-md border border-pitch-300 px-4 py-2.5 text-sm font-medium text-pitch-900 hover:bg-pitch-100"
        >
          Create franchise
        </Link>
        {continueHref ? (
          <Link
            href={continueHref}
            className="rounded-md border border-pitch-300 px-4 py-2.5 text-sm font-medium text-pitch-900 hover:bg-pitch-100"
          >
            Continue to{" "}
            {activeSeatName
              ? `${activeSeatName}${activeLeagueName ? ` · ${activeLeagueName}` : ""}`
              : "last league"}
          </Link>
        ) : null}
        {showPlatform ? (
          <Link
            href="/platform-administration"
            className="rounded-md border border-pitch-300 px-4 py-2.5 text-sm font-medium text-pitch-900 hover:bg-pitch-100"
          >
            Platform Administration
          </Link>
        ) : null}
      </section>

      <section className="max-w-2xl space-y-2 border-l-4 border-pitch-600 py-1 pl-4 text-sm text-pitch-800">
        {seatCount === 0 ? (
          <p>
            No franchise is linked yet. Create one when self-serve opens, or ask
            a League Owner to link your account to a seat.
          </p>
        ) : seatCount === 1 ? (
          <p>
            You have one franchise. Open it to reach the league table and other
            league tools, or create another franchise later.
          </p>
        ) : (
          <p>
            You have {seatCount} franchises. Select which one to open before
            viewing league table or matchday for that community.
          </p>
        )}
      </section>
    </div>
  );
}
