/** Format cup weekend dates for round headers, e.g. "5–8 Feb 2027". */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
}

export function formatCupDateRange(
  startsOn: string | null | undefined,
  endsOn: string | null | undefined,
): string | null {
  if (!startsOn) return null;
  const start = parseDay(startsOn);
  const end = parseDay(endsOn ?? startsOn);
  if (!start || !end) return null;

  const sy = start.getUTCFullYear();
  const sm = start.getUTCMonth();
  const sd = start.getUTCDate();
  const ey = end.getUTCFullYear();
  const em = end.getUTCMonth();
  const ed = end.getUTCDate();

  if (sy === ey && sm === em && sd === ed) {
    return `${sd} ${MONTHS[sm]} ${sy}`;
  }
  if (sy === ey && sm === em) {
    return `${sd}–${ed} ${MONTHS[sm]} ${sy}`;
  }
  if (sy === ey) {
    return `${sd} ${MONTHS[sm]} – ${ed} ${MONTHS[em]} ${sy}`;
  }
  return `${sd} ${MONTHS[sm]} ${sy} – ${ed} ${MONTHS[em]} ${ey}`;
}
