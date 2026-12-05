"use client";

import { useState } from "react";

import { SideNav } from "@/components/layout/side-nav";
import { TopNav } from "@/components/layout/top-nav";
import type { ActiveFranchise } from "@/lib/league/active-franchise";
import { LeagueSlugProvider } from "@/lib/league/league-slug-context";
import type { LeagueRecord } from "@/lib/league/leagues";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import type { SessionUser } from "@/lib/supabase/auth";
import type { UserRole } from "@/types/database";

export function AppShell({
  children,
  search,
  sessionUser = null,
  displayName = null,
  role = null,
  league = null,
  activeFranchise = null,
}: {
  children: React.ReactNode;
  search?: React.ReactNode;
  sessionUser?: SessionUser | null;
  displayName?: string | null;
  role?: UserRole | null;
  league?: LeagueRecord | null;
  activeFranchise?: ActiveFranchise | null;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const slug = league?.slug ?? DEFAULT_LEAGUE_SLUG;

  return (
    <LeagueSlugProvider slug={slug}>
      <div className="flex min-h-full flex-1">
        {/* Desktop left nav */}
        <aside className="hidden w-60 shrink-0 border-r border-pitch-800 bg-pitch-900 lg:block">
          <div className="sticky top-0 h-screen overflow-y-auto">
            <SideNav
              role={role}
              leagueSlug={league?.slug ?? null}
              leagueName={league?.name ?? null}
            />
          </div>
        </aside>

        {/* Mobile drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-pitch-950/50"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 h-full w-64 max-w-[85vw] bg-pitch-900 shadow-xl">
              <SideNav
                role={role}
                leagueSlug={league?.slug ?? null}
                leagueName={league?.name ?? null}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopNav
            onMenuClick={() => setMobileOpen(true)}
            search={search}
            sessionUser={sessionUser}
            displayName={displayName}
            leagueName={league?.name ?? null}
            hasActiveFranchise={Boolean(activeFranchise)}
          />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
        </div>
      </div>
    </LeagueSlugProvider>
  );
}
