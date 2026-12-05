"use client";

import { createContext, useContext } from "react";

import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

const LeagueSlugContext = createContext<string>(DEFAULT_LEAGUE_SLUG);

/** Provide the current community slug from a server layout / AppShell. */
export function LeagueSlugProvider({
  slug,
  children,
}: {
  slug: string | null;
  children: React.ReactNode;
}) {
  return (
    <LeagueSlugContext.Provider value={slug || DEFAULT_LEAGUE_SLUG}>
      {children}
    </LeagueSlugContext.Provider>
  );
}

/** Current `/l/{slug}` community — no `usePathname` (prerender-safe). */
export function useLeagueSlug(): string {
  return useContext(LeagueSlugContext);
}
