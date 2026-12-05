/**
 * Collapse ownership rows that are the same stint under spelling-merge
 * duplicate `players` ids (same season/team/club/position/window).
 */

export type OwnershipDedupeKey = {
  season_id: string;
  team_id: string;
  club: string | null;
  position: string;
  acquired_at: string;
  released_at: string | null;
  goals_while_owned: number;
};

export function dedupePlayerOwnershipHistory<T extends OwnershipDedupeKey>(
  rows: T[],
): T[] {
  const byKey = new Map<string, T>();
  for (const row of rows) {
    const key = [
      row.season_id,
      row.team_id,
      row.club ?? "",
      row.position,
      row.acquired_at,
      row.released_at ?? "",
    ].join("|");
    const prev = byKey.get(key);
    if (!prev || row.goals_while_owned > prev.goals_while_owned) {
      byKey.set(key, row);
    }
  }
  return [...byKey.values()];
}

/** Career goals from deduped ownership stints (not raw peer player_id sums). */
export function careerGoalsFromOwnership(
  ownership: Pick<OwnershipDedupeKey, "goals_while_owned">[],
): number {
  return ownership.reduce((sum, row) => sum + row.goals_while_owned, 0);
}
