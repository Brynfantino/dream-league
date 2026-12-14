/**
 * Hybrid cutover gate for Goal API → official ledger writes.
 *
 * Opt-in dual-write:
 * - GOAL_API_LEDGER_WRITE=1 enables ledger writes
 * - GOAL_API_CUTOVER_AT=YYYY-MM-DD — only moments on/after this date land
 *
 * When either is unset, Matchday feed still updates; official ledger is untouched
 * so the active season can be caught up manually before trusting live appends.
 */

export function goalApiLedgerWriteEnabled(): boolean {
  const raw = (process.env.GOAL_API_LEDGER_WRITE ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Parse cutover as a calendar date (YYYY-MM-DD). ISO datetimes use the date
 * portion only — `occurred_on` on the ledger is date-only.
 */
export function goalApiCutoverDate(): string | null {
  const raw = (process.env.GOAL_API_CUTOVER_AT ?? "").trim();
  if (!raw) return null;
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? null;
}

export function isOnOrAfterCutover(
  occurredOn: string,
  cutoverDate: string | null = goalApiCutoverDate(),
): boolean {
  if (!cutoverDate) return false;
  return occurredOn >= cutoverDate;
}

export type LedgerWriteGate =
  | { allowed: true; cutoverDate: string }
  | { allowed: false; reason: string };

export function evaluateLedgerWriteGate(occurredOn: string): LedgerWriteGate {
  if (!goalApiLedgerWriteEnabled()) {
    return { allowed: false, reason: "goal_api_ledger_write_disabled" };
  }
  const cutoverDate = goalApiCutoverDate();
  if (!cutoverDate) {
    return { allowed: false, reason: "goal_api_cutover_at_unset" };
  }
  if (!isOnOrAfterCutover(occurredOn, cutoverDate)) {
    return { allowed: false, reason: "before_goal_api_cutover" };
  }
  return { allowed: true, cutoverDate };
}
