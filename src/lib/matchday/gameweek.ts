/** Fantasy football gameweeks: Tuesday 00:00 → next Tuesday 00:00 (Europe/London). */

export const GAMEWEEK_TZ = "Europe/London";

export type Gameweek = {
  /** London calendar date of the Tuesday start (YYYY-MM-DD). */
  id: string;
  startsAt: Date;
  /** Exclusive end (next Tuesday 00:00 London). */
  endsAt: Date;
  label: string;
  rangeLabel: string;
  isCurrent: boolean;
};

function londonDateKey(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: GAMEWEEK_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  ) as { year: string; month: string; day: string };
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function londonWeekdayMon0(date: Date): number {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: GAMEWEEK_TZ,
    weekday: "short",
  }).format(date);
  const map: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  return map[short] ?? 0;
}

function addCalendarDays(dateKey: string, delta: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + delta));
  return utc.toISOString().slice(0, 10);
}

/** UTC instant for 00:00 on a London calendar date. */
export function londonMidnightUtc(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  let t = Date.UTC(year, month - 1, day, 0, 0, 0);

  for (let i = 0; i < 6; i += 1) {
    const asDate = new Date(t);
    const key = londonDateKey(asDate);
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: GAMEWEEK_TZ,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(asDate),
    );
    const minute = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: GAMEWEEK_TZ,
        minute: "2-digit",
      }).format(asDate),
    );

    if (key === dateKey && hour === 0 && minute === 0) {
      return asDate;
    }

    const keyNoon = Date.parse(`${key}T12:00:00Z`);
    const wantNoon = Date.parse(`${dateKey}T12:00:00Z`);
    t += wantNoon - keyNoon - (hour * 3600 + minute * 60) * 1000;
  }

  return new Date(t);
}

function formatRangeLabel(startKey: string, endExclusiveKey: string): string {
  const endInclusiveKey = addCalendarDays(endExclusiveKey, -1);
  const start = londonMidnightUtc(startKey);
  const end = londonMidnightUtc(endInclusiveKey);
  const startLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: GAMEWEEK_TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(start);
  const endLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: GAMEWEEK_TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(end);
  return `${startLabel} – ${endLabel}`;
}

function buildGameweek(startKey: string): Gameweek {
  const endKey = addCalendarDays(startKey, 7);
  const startsAt = londonMidnightUtc(startKey);
  const endsAt = londonMidnightUtc(endKey);
  const current = resolveGameweekStartKey(new Date());
  return {
    id: startKey,
    startsAt,
    endsAt,
    label: `Gameweek · ${formatRangeLabel(startKey, endKey)}`,
    rangeLabel: formatRangeLabel(startKey, endKey),
    isCurrent: startKey === current,
  };
}

function resolveGameweekStartKey(ref: Date): string {
  const todayKey = londonDateKey(ref);
  const weekday = londonWeekdayMon0(ref);
  const daysSinceTuesday = (weekday - 1 + 7) % 7;
  return addCalendarDays(todayKey, -daysSinceTuesday);
}

/** Gameweek containing `ref` (default now). */
export function resolveGameweek(ref: Date = new Date()): Gameweek {
  return buildGameweek(resolveGameweekStartKey(ref));
}

/** Resolve by Tuesday start id, or null if the id is not YYYY-MM-DD. */
export function resolveGameweekById(
  id: string | null | undefined,
): Gameweek | null {
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(id)) return null;
  const [year, month, day] = id.split("-").map(Number);
  // Non-Tuesday ids still resolve to the week that contains that London day.
  const noonProbe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return buildGameweek(resolveGameweekStartKey(noonProbe));
}

export function shiftGameweek(gameweek: Gameweek, deltaWeeks: number): Gameweek {
  const nextStart = addCalendarDays(gameweek.id, deltaWeeks * 7);
  return buildGameweek(nextStart);
}

/** Nearby weeks for a picker: older → newer, centred on `gameweek`. */
export function listNearbyGameweeks(
  gameweek: Gameweek,
  radius = 3,
): Gameweek[] {
  const weeks: Gameweek[] = [];
  for (let delta = -radius; delta <= radius; delta += 1) {
    weeks.push(shiftGameweek(gameweek, delta));
  }
  return weeks;
}

/** London calendar day key for an event instant. */
export function eventLondonDateKey(iso: string): string {
  return londonDateKey(new Date(iso));
}

/** e.g. THURSDAY 26 NOVEMBER */
export function formatFeedDayHeading(isoOrDateKey: string): string {
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(isoOrDateKey)
      ? londonMidnightUtc(isoOrDateKey)
      : new Date(isoOrDateKey);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: GAMEWEEK_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(date)
    .toUpperCase();
}

/** e.g. SATURDAY — for crest panel lists spanning a full gameweek. */
export function formatEventWeekday(isoOrDateKey: string): string {
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(isoOrDateKey)
      ? londonMidnightUtc(isoOrDateKey)
      : new Date(isoOrDateKey);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: GAMEWEEK_TZ,
    weekday: "long",
  })
    .format(date)
    .toUpperCase();
}
