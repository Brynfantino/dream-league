"use client";

import { createContext, useContext } from "react";

import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

const LeagueSlugContext = createContext<string | null>(null);

/** Provide the current community slug from a server layout / AppShell. */
export function LeagueSlugProvider({
  slug,
  children,
}: {
  slug: string | null;
  children: React.ReactNode;
}) {
  return (
    <LeagueSlugContext.Provider value={slug}>
      {children}
    </LeagueSlugContext.Provider>
  );
}

/**
 * Current `/l/{slug}` community — no `usePathname` (prerender-safe).
 * Platform pages (no league shell) fall back to the default slug for
 * callers that still need a concrete value.
 */
export function useLeagueSlug(): string {
  return useContext(LeagueSlugContext) ?? DEFAULT_LEAGUE_SLUG;
}
