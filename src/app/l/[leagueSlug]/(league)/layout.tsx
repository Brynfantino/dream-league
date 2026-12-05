import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import { GlobalSearchLoader } from "@/components/search/global-search-loader";
import { getActiveFranchise } from "@/lib/league/active-franchise";
import { getLeagueBySlug } from "@/lib/league/leagues";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";

// League shell awaits params (and session) before Suspense so Founders never
// flashes the Dream League search slug — allow blocking navigations here.
export const instant = false;

export default async function LeagueLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ leagueSlug: string }>;
}) {
  // Resolve slug before Suspense so the fallback search / LeagueSlugProvider
  // never default to dream-league while Founders (etc.) is streaming in.
  const { leagueSlug } = await params;

  return (
    <Suspense
      fallback={
        <AppShell
          sessionUser={null}
          displayName={null}
          role={null}
          league={{ id: "", slug: leagueSlug, name: leagueSlug }}
          activeFranchise={null}
          search={
            <Suspense fallback={<GlobalSearchFallback />}>
              <GlobalSearchLoader leagueSlug={leagueSlug} />
            </Suspense>
          }
        >
          {children}
        </AppShell>
      }
    >
      <LeagueLayoutWithSession leagueSlug={leagueSlug}>
        {children}
      </LeagueLayoutWithSession>
    </Suspense>
  );
}

async function LeagueLayoutWithSession({
  children,
  leagueSlug,
}: {
  children: React.ReactNode;
  leagueSlug: string;
}) {
  await connection();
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
