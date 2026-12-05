import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import { GlobalSearchLoader } from "@/components/search/global-search-loader";
import { getActiveFranchise } from "@/lib/league/active-franchise";
import { getLeagueBySlug } from "@/lib/league/leagues";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";

export default function LeagueLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ leagueSlug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <AppShell
          sessionUser={null}
          displayName={null}
          role={null}
          league={null}
          activeFranchise={null}
          search={
            <Suspense fallback={<GlobalSearchFallback />}>
              <GlobalSearchLoader />
            </Suspense>
          }
        >
          {children}
        </AppShell>
      }
    >
      <LeagueLayoutWithSession params={params}>
        {children}
      </LeagueLayoutWithSession>
    </Suspense>
  );
}

async function LeagueLayoutWithSession({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ leagueSlug: string }>;
}) {
  await connection();
  const { leagueSlug } = await params;
  const league = await getLeagueBySlug(leagueSlug);
  if (!league) notFound();

  const sessionUser = await getSessionUser();
  const activeFranchise = await getActiveFranchise();
  const franchiseForLeague =
    activeFranchise?.leagueSlug === league.slug ? activeFranchise : null;

  // League features require an explicit franchise selection for this community.
  if (!franchiseForLeague) {
    if (!sessionUser) {
      redirect("/login?next=/select-franchise");
    }
    redirect("/select-franchise");
  }

  const search = (
    <Suspense fallback={<GlobalSearchFallback />}>
      <GlobalSearchLoader leagueSlug={leagueSlug} />
    </Suspense>
  );

  const profile = await getCurrentProfile();

  return (
    <AppShell
      sessionUser={sessionUser}
      displayName={profile?.display_name ?? null}
      role={profile?.role ?? null}
      league={league}
      activeFranchise={franchiseForLeague}
      search={search}
    >
      {children}
    </AppShell>
  );
}
