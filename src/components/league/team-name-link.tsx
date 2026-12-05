"use client";

import Link from "next/link";

import { useLeagueSlug } from "@/lib/league/league-slug-context";
import { teamPageHref } from "@/lib/league/team-links";

type TeamNameLinkProps = {
  name: string;
  /** Active-season team id for Team Page. Null = no link (e.g. former franchise). */
  teamId: string | null | undefined;
  className?: string;
  /** Overrides the community from LeagueSlugProvider when set. */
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
  const ctxSlug = useLeagueSlug();
  const slug = leagueSlug ?? ctxSlug;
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
