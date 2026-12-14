import type {
  GoalEvent,
  GoalEventType,
  PlayerPosition,
} from "@/types/database";

export type SquadOutfieldMember = {
  player_id: string;
  name: string;
  club: string | null;
  position: PlayerPosition;
  /** outfield_goal events for this team in the active season */
  goals: number;
  /** Membership acquired_at (date-only / ISO); null when unknown. */
  joined_on: string | null;
};

export type SquadGoalkeeper = {
  goalkeeper_club_id: string;
  name: string;
  /** gk_conceded events for this club while owned by this team */
  concessions: number;
  /** Membership acquired_at (date-only / ISO); null when unknown. */
  joined_on: string | null;
};

const POSITION_ORDER: Record<PlayerPosition, number> = {
  DEF: 0,
  MID: 1,
  FWD: 2,
};

export function sortOutfieldSquad(
  members: SquadOutfieldMember[],
): SquadOutfieldMember[] {
  return [...members].sort((a, b) => {
    const byPos = POSITION_ORDER[a.position] - POSITION_ORDER[b.position];
    if (byPos !== 0) return byPos;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Collapse duplicate end-of-season rows that share name+club+position.
 * Seed joins can multiply when the global players table has spelling-merge
 * duplicates (same identity, different ids).
 */
export function dedupeOutfieldSquadByIdentity(
  members: SquadOutfieldMember[],
): SquadOutfieldMember[] {
  const byKey = new Map<string, SquadOutfieldMember>();
  for (const member of members) {
    const key = `${member.position}|${member.name}|${member.club ?? ""}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, member);
      continue;
    }
    const next: SquadOutfieldMember = {
      ...prev,
      goals: Math.max(prev.goals, member.goals),
      joined_on:
        prev.joined_on && member.joined_on
          ? prev.joined_on <= member.joined_on
            ? prev.joined_on
            : member.joined_on
          : prev.joined_on ?? member.joined_on,
    };
    byKey.set(key, next);
  }
  return [...byKey.values()];
}

/** Count outfield_goal events per player_id (team events already filtered). */
export function countOutfieldGoalsByPlayer(
  events: Pick<GoalEvent, "event_type" | "player_id">[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.event_type !== ("outfield_goal" satisfies GoalEventType)) continue;
    if (!event.player_id) continue;
    counts.set(event.player_id, (counts.get(event.player_id) ?? 0) + 1);
  }
  return counts;
}

/** Count gk_conceded events for one goalkeeper club (team events already filtered). */
export function countGoalkeeperConcessions(
  events: Pick<GoalEvent, "event_type" | "goalkeeper_club_id">[],
  goalkeeperClubId: string,
): number {
  let total = 0;
  for (const event of events) {
    if (event.event_type !== ("gk_conceded" satisfies GoalEventType)) continue;
    if (event.goalkeeper_club_id === goalkeeperClubId) total += 1;
  }
  return total;
}

/**
 * Squad contribution for display (PRD §7): outfield goals add, concessions subtract.
 * League Points / table total remain GF − GA from deriveStandings — do not sum these
 * row values when ownership has changed mid-season.
 */
export function outfieldContribution(goals: number): number {
  return goals;
}

export function goalkeeperContribution(concessions: number): number {
  return -concessions;
}

/** Format a signed contribution for the squad table (+5, −17, 0). */
export function formatContribution(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

export type TeamHistoryOutfield = {
  player_id: string;
  name: string;
  club: string | null;
  position: PlayerPosition;
  /** outfield_goal events for this team during released ownership stint(s) */
  goals: number;
  /** Earliest acquired_at across stints on this team. */
  joined_on: string | null;
  /** Latest released_at across stints on this team. */
  left_on: string | null;
};

export type TeamHistoryGoalkeeper = {
  goalkeeper_club_id: string;
  name: string;
  /** gk_conceded events for this team during released ownership stint(s) */
  concessions: number;
  /** Earliest acquired_at across stints on this team. */
  joined_on: string | null;
  /** Latest released_at across stints on this team. */
  left_on: string | null;
};

/** Compare goal_events.occurred_on (date) to membership acquired_at / released_at. */
export function eventInOwnershipWindow(
  occurredOn: string,
  acquiredAt: string,
  releasedAt: string | null,
): boolean {
  const on = occurredOn.slice(0, 10);
  const start = acquiredAt.slice(0, 10);
  if (on < start) return false;
  if (releasedAt === null) return true;
  return on <= releasedAt.slice(0, 10);
}

export type OwnershipStint = {
  acquired_at: string;
  released_at: string | null;
};

/** First join / last leave across one or more ownership stints. */
export function ownershipStintBounds(stints: OwnershipStint[]): {
  joined_on: string | null;
  left_on: string | null;
} {
  if (stints.length === 0) return { joined_on: null, left_on: null };
  const joinedDates = stints
    .map((s) => s.acquired_at.slice(0, 10))
    .filter(Boolean)
    .sort();
  const leftDates = stints
    .map((s) => (s.released_at ? s.released_at.slice(0, 10) : null))
    .filter((d): d is string => Boolean(d))
    .sort();
  return {
    joined_on: joinedDates[0] ?? null,
    left_on: leftDates.length > 0 ? leftDates[leftDates.length - 1]! : null,
  };
}

/** Display membership dates (UTC for date-only strings). */
export function formatMembershipDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const [y, m, d] = day.split("-").map(Number);
    if (!y || !m || !d) return "—";
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Count outfield_goal events for a player on a team within any of the given
 * ownership stints (occurred_on in [acquired, released]).
 */
export function countOutfieldGoalsInStints(
  events: Pick<
    GoalEvent,
    "event_type" | "team_id" | "player_id" | "occurred_on"
  >[],
  teamId: string,
  playerId: string,
  stints: OwnershipStint[],
): number {
  let total = 0;
  for (const event of events) {
    if (event.event_type !== ("outfield_goal" satisfies GoalEventType)) continue;
    if (event.team_id !== teamId || event.player_id !== playerId) continue;
    const inWindow = stints.some((stint) =>
      eventInOwnershipWindow(
        event.occurred_on,
        stint.acquired_at,
        stint.released_at,
      ),
    );
    if (inWindow) total += 1;
  }
  return total;
}

/**
 * Count gk_conceded events for a club on a team within any of the given
 * ownership stints.
 */
export function countGoalkeeperConcessionsInStints(
  events: Pick<
    GoalEvent,
    "event_type" | "team_id" | "goalkeeper_club_id" | "occurred_on"
  >[],
  teamId: string,
  goalkeeperClubId: string,
  stints: OwnershipStint[],
): number {
  let total = 0;
  for (const event of events) {
    if (event.event_type !== ("gk_conceded" satisfies GoalEventType)) continue;
    if (event.team_id !== teamId) continue;
    if (event.goalkeeper_club_id !== goalkeeperClubId) continue;
    const inWindow = stints.some((stint) =>
      eventInOwnershipWindow(
        event.occurred_on,
        stint.acquired_at,
        stint.released_at,
      ),
    );
    if (inWindow) total += 1;
  }
  return total;
}

export function sortTeamHistoryOutfield(
  members: TeamHistoryOutfield[],
): TeamHistoryOutfield[] {
  return [...members].sort((a, b) => {
    const byPos = POSITION_ORDER[a.position] - POSITION_ORDER[b.position];
    if (byPos !== 0) return byPos;
    return a.name.localeCompare(b.name);
  });
}

export function sortTeamHistoryGoalkeepers(
  clubs: TeamHistoryGoalkeeper[],
): TeamHistoryGoalkeeper[] {
  return [...clubs].sort((a, b) => a.name.localeCompare(b.name));
}
