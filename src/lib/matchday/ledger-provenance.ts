/** Provenance tags for official `goal_events` rows. */
export type GoalEventSource = "import" | "goal_api" | "manual";

export function goalApiLedgerNotes(args: {
  providerEventId: string;
  matchQuality: string | null;
  fixtureLabel: string | null;
  minute: string | null;
  goalApiPlayerId?: string | null;
}): string {
  const quality = args.matchQuality ?? "unknown";
  const fixture = args.fixtureLabel ?? "unknown fixture";
  const minute = args.minute ? `${args.minute}'` : "n/a";
  const playerId = args.goalApiPlayerId
    ? ` · apiPlayer=${args.goalApiPlayerId}`
    : "";
  return `goal_api:${args.providerEventId} · ${quality} · ${fixture} · ${minute}${playerId}`;
}

export function manualLedgerNotes(detail?: string | null): string {
  const extra = detail?.trim();
  return extra ? `manual: ${extra}` : "manual: commissioner catch-up";
}

export function parseSourceFromNotes(
  notes: string | null | undefined,
): GoalEventSource | null {
  if (!notes) return null;
  if (notes.startsWith("import:")) return "import";
  if (notes.startsWith("goal_api:")) return "goal_api";
  if (notes.startsWith("manual:")) return "manual";
  return null;
}
