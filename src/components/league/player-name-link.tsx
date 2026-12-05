"use client";

import Link from "next/link";

import { useLeagueSlug } from "@/lib/league/league-slug-context";
import { playerPageHref } from "@/lib/league/player-links";

type PlayerNameLinkProps = {
  name: string;
  playerId: string | null | undefined;
  className?: string;
  /** Overrides the community from LeagueSlugProvider when set. */
  leagueSlug?: string;
};

/**
 * Player names link to Player Profile when a players.id is available.
 * Stays inside the current community (`/l/{slug}/…`).
 */
export function PlayerNameLink({
  name,
  playerId,
  className,
  leagueSlug,
}: PlayerNameLinkProps) {
  const ctxSlug = useLeagueSlug();
  const slug = leagueSlug ?? ctxSlug;
  const base =
    className ?? "font-medium underline-offset-4 hover:underline";

  if (!playerId) {
    return <span className={className}>{name}</span>;
  }

  return (
    <Link href={playerPageHref(playerId, slug)} className={base}>
      {name}
    </Link>
  );
}
