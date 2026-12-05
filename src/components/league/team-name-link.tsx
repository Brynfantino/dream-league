"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  DEFAULT_LEAGUE_SLUG,
  leagueSlugFromPathname,
} from "@/lib/league/paths";
import { teamPageHref } from "@/lib/league/team-links";

type TeamNameLinkProps = {
  name: string;
  /** Active-season team id for Team Page. Null = no link (e.g. former franchise). */
  teamId: string | null | undefined;
  className?: string;
  /** Defaults to the league site from the current pathname. */
  leagueSlug?: string;
};

/**
 * Universal franchise navigation: team names link to Team Page when an
 * active-season team id is available. Stays inside the current community.
 */
export function TeamNameLink({
  name,
  teamId,
  className,
  leagueSlug,
}: TeamNameLinkProps) {
  const pathname = usePathname();
  const slug =
    leagueSlug ?? leagueSlugFromPathname(pathname) ?? DEFAULT_LEAGUE_SLUG;
  const base =
    className ?? "font-medium underline-offset-4 hover:underline";

  if (!teamId) {
    return <span className={className}>{name}</span>;
  }

  return (
    <Link href={teamPageHref(teamId, slug)} className={base}>
      {name}
    </Link>
  );
}
