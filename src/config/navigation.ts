import { leaguePath } from "@/lib/league/paths";

export type NavItem = {
  href: string;
  label: string;
};

/**
 * Primary destinations — labels match PRD §13 Application Pages where listed.
 * Dream League History is the archive hub (Trophy Room + All-Time Table).
 * Paths are in-league (no `/l/{slug}` prefix); use `leagueNav` to prefix.
 */
export const primaryNavPaths: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/league-table", label: "League Table" },
  { href: "/matchday-centre", label: "Gameweek Tracker" },
  { href: "/team-page", label: "Team Page" },
  { href: "/player-directory", label: "Player Directory" },
  { href: "/transfer-centre", label: "Transfer Centre" },
  { href: "/cup-centre", label: "Cup Centre" },
  { href: "/dream-league-history", label: "Dream League History" },
];

/** Global (not league-scoped) destinations. */
export const globalNav: NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/select-franchise", label: "My Franchises" },
  { href: "/create-franchise", label: "Create franchise" },
  { href: "/account-settings", label: "Account Settings" },
];

/**
 * Secondary surfaces inside Dream League History (in-league paths).
 */
export const historyNavPaths: NavItem[] = [
  { href: "/dream-league-history/trophy-room", label: "Trophy Room" },
  { href: "/dream-league-history/cup-history", label: "Cup History" },
  { href: "/dream-league-history/all-time-table", label: "All-Time Table" },
  {
    href: "/dream-league-history/season-archive",
    label: "Season Archive",
  },
  {
    href: "/dream-league-history/records",
    label: "Records & Insights",
  },
  {
    href: "/dream-league-history/franchise-history",
    label: "Franchise History",
  },
];

/**
 * Commissioner Console — league operations (League Owner); in-league path.
 */
export const commissionerNavPaths: NavItem[] = [
  { href: "/commissioner-console", label: "Commissioner Console" },
];

/**
 * Platform Administration — competition structure (global).
 */
export const platformNav: NavItem[] = [
  { href: "/platform-administration", label: "Platform Administration" },
];

/** Prefix in-league nav items with `/l/{slug}`. */
export function leagueNav(leagueSlug: string, items: NavItem[]): NavItem[] {
  return items.map((item) => ({
    ...item,
    href: leaguePath(leagueSlug, item.href),
  }));
}

/** @deprecated Prefer leagueNav(slug, primaryNavPaths) inside a league site. */
export const primaryNav: NavItem[] = [
  ...primaryNavPaths,
  { href: "/account-settings", label: "Account Settings" },
];

/** @deprecated Prefer leagueNav(slug, historyNavPaths). */
export const historyNav = historyNavPaths;

/** @deprecated Prefer leagueNav(slug, commissionerNavPaths). */
export const commissionerNav = commissionerNavPaths;
