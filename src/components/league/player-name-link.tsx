"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { playerPageHref } from "@/lib/league/player-links";
import {
  DEFAULT_LEAGUE_SLUG,
  leagueSlugFromPathname,
} from "@/lib/league/paths";

type PlayerNameLinkProps = {
  name: string;
  playerId: string | null | undefined;
  className?: string;
  /** Defaults to the league site from the current pathname. */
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
  const pathname = usePathname();
  const slug =
    leagueSlug ?? leagueSlugFromPathname(pathname) ?? DEFAULT_LEAGUE_SLUG;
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
