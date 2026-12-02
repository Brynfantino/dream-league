"use client";

import { useEffect, useState, useEffectEvent } from "react";

import type {
  EnrichedMatchdayEvent,
  LiveStandingRow,
} from "@/lib/matchday/live-standings";

type FeedResponse = {
  ok: boolean;
  seasonLabel: string;
  ownership: { outfield: number; goalkeepers: number };
  counts: { total: number; goals: number; conceded: number };
  live: boolean;
  baselineSource: "official" | "seed_snapshot";
  events: EnrichedMatchdayEvent[];
  standings: LiveStandingRow[];
};

function eventTone(type: EnrichedMatchdayEvent["event_type"]): string {
  switch (type) {
    case "outfield_goal":
      return "border-l-pitch-600";
    case "gk_conceded":
      return "border-l-red-700";
    case "match_started":
      return "border-l-amber-600";
    case "match_finished":
      return "border-l-pitch-800";
    default:
      return "border-l-pitch-300";
  }
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function positionDeltaLabel(delta: number): string | null {
  if (delta === 0) return null;
  return delta > 0 ? `↑${delta}` : `↓${Math.abs(delta)}`;
}

export function MatchdayCentreView({
  initial,
  allowSimulate = false,
}: {
  initial: FeedResponse;
  allowSimulate?: boolean;
}) {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState<"idle" | "refreshing" | "error">("idle");
  const [simulateBusy, setSimulateBusy] = useState(false);

  const refresh = useEffectEvent(async () => {
    setStatus("refreshing");
    try {
      const res = await fetch("/api/matchday/events", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as FeedResponse;
      setData(json);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      void refresh();
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  async function runSimulate(scenario: "engagement" | "reset") {
    setSimulateBusy(true);
    try {
      await fetch("/api/matchday/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      await refresh();
    } finally {
      setSimulateBusy(false);
    }
  }

  const standings = data.standings ?? [];
  const events = data.events ?? [];
  const movers = standings.filter((row) => row.touched);

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden border-y border-pitch-200 bg-gradient-to-br from-pitch-900 via-pitch-800 to-pitch-950 px-5 py-7 text-pitch-50 sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 18% 20%, rgba(243,226,192,0.28), transparent 42%), radial-gradient(circle at 88% 8%, rgba(156,188,143,0.22), transparent 38%)",
          }}
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <p className="font-display text-4xl tracking-wide text-[#f3e2c0] sm:text-5xl">
              Dream League
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-2 font-display text-2xl tracking-wide ${
                  data.live ? "text-white" : "text-pitch-200"
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    data.live
                      ? "animate-matchday-pulse bg-emerald-400"
                      : "bg-pitch-500"
                  }`}
                />
                {data.live ? "LIVE" : "WAITING"}
              </span>
              <span className="text-sm text-pitch-200">{data.seasonLabel}</span>
            </div>
            <p className="max-w-xl text-sm leading-relaxed text-pitch-100">
              Who scored, who conceded, which franchise benefited — and how the
              live table moved.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 sm:gap-6">
            <Stat label="Goals for" value={String(data.counts.goals)} />
            <Stat label="Conceded" value={String(data.counts.conceded)} />
            <Stat label="Franchises hit" value={String(movers.length)} />
          </div>
        </div>
        <p className="relative mt-4 text-xs text-pitch-300">
          {data.ownership.outfield} outfield · {data.ownership.goalkeepers} GK
          clubs tracked
          {status === "refreshing"
            ? " · refreshing…"
            : status === "error"
              ? " · refresh failed"
              : " · updates each minute"}
          {data.baselineSource === "seed_snapshot"
            ? " · provisional table from season snapshot"
            : " · provisional on official standings"}
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.9fr)] lg:items-start">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl tracking-wide text-pitch-950">
                Live feed
              </h2>
              <p className="mt-1 text-sm text-pitch-700">
                Every Dream League event shows its table consequence.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void refresh()}
                className="border border-pitch-300 bg-white/70 px-3 py-1.5 text-sm text-pitch-800 transition hover:border-pitch-600"
              >
                Refresh now
              </button>
              {allowSimulate ? (
                <>
                  <button
                    type="button"
                    disabled={simulateBusy}
                    onClick={() => void runSimulate("engagement")}
                    className="border border-pitch-700 bg-pitch-900 px-3 py-1.5 text-sm text-pitch-50 transition hover:bg-pitch-800 disabled:opacity-60"
                  >
                    {simulateBusy ? "Adding…" : "Add sample events"}
                  </button>
                  <button
                    type="button"
                    disabled={simulateBusy}
                    onClick={() => void runSimulate("reset")}
                    className="border border-pitch-300 bg-transparent px-3 py-1.5 text-sm text-pitch-700 transition hover:border-pitch-600 disabled:opacity-60"
                  >
                    Reset demo
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {events.length === 0 ? (
            <p className="border-l-4 border-pitch-300 py-3 pl-4 text-sm text-pitch-700">
              No Matchday events yet. When Goal API posts a Dream League–relevant
              goal, it will land here with the standings impact beside it.
            </p>
          ) : (
            <ol className="divide-y divide-pitch-200/80 border-y border-pitch-200/80">
              {events.map((event, index) => (
                <FeedItem key={event.id} event={event} index={index} />
              ))}
            </ol>
          )}
        </section>

        <aside className="space-y-3 lg:sticky lg:top-6">
          <div>
            <h2 className="font-display text-2xl tracking-wide text-pitch-950">
              Live standings
            </h2>
            <p className="mt-1 text-sm text-pitch-700">
              Official baseline plus today’s Matchday goals — not written to the
              league ledger yet.
            </p>
          </div>
          <LiveStandingsTable rows={standings} />
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-300">
        {label}
      </p>
      <p className="font-display text-3xl tracking-wide text-white">{value}</p>
    </div>
  );
}

function FeedItem({
  event,
  index,
}: {
  event: EnrichedMatchdayEvent;
  index: number;
}) {
  const consequence = event.consequence;

  return (
    <li
      className={`matchday-feed-item border-l-4 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)}`}
      style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-medium text-pitch-950">{event.headline}</p>
        <time className="font-mono text-xs text-pitch-600">
          {formatTime(event.occurred_at)}
          {event.minute ? ` · ${event.minute}'` : ""}
        </time>
      </div>

      {event.event_type === "outfield_goal" ||
      event.event_type === "gk_conceded" ? (
        <dl className="mt-2 grid gap-1 text-sm text-pitch-800 sm:grid-cols-2">
          {event.event_type === "outfield_goal" ? (
            <>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
                  Scorer
                </dt>
                <dd className="font-medium">
                  {event.player_name ?? "Unknown"}
                  {event.player_club ? (
                    <span className="font-normal text-pitch-600">
                      {" "}
                      · {event.player_club}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
                  Franchise
                </dt>
                <dd className="font-medium">
                  {event.dream_league_team ?? "—"}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
                  Conceded
                </dt>
                <dd className="font-medium">
                  {event.goalkeeper_club ?? "Unknown club"}
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
                  Franchise
                </dt>
                <dd className="font-medium">
                  {event.dream_league_team ?? "—"}
                </dd>
              </div>
            </>
          )}
        </dl>
      ) : event.detail ? (
        <p className="mt-1 text-sm text-pitch-700">{event.detail}</p>
      ) : null}

      {consequence ? (
        <p
          className={`mt-2 border-l-2 pl-3 text-sm font-medium ${
            consequence.kind === "gf"
              ? "border-pitch-600 text-pitch-800"
              : "border-red-700 text-red-800"
          }`}
        >
          {consequence.summary}
        </p>
      ) : event.event_type === "match_started" ||
        event.event_type === "match_finished" ? (
        <p className="mt-2 text-sm text-pitch-600">
          No table change yet — waiting on Dream League goals.
        </p>
      ) : null}
    </li>
  );
}

function LiveStandingsTable({ rows }: { rows: LiveStandingRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="border-l-4 border-pitch-300 py-3 pl-4 text-sm text-pitch-700">
        Standings unavailable.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto border-y border-pitch-200/80">
      <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
        <caption className="sr-only">
          Live provisional Dream League standings including today’s Matchday
          events
        </caption>
        <thead>
          <tr className="border-b border-pitch-300 text-pitch-700">
            <th scope="col" className="px-2 py-2 font-semibold">
              #
            </th>
            <th scope="col" className="px-2 py-2 font-semibold">
              Team
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              GF
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              GA
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              Pts
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              Δ
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const delta = positionDeltaLabel(row.positionDelta);
            return (
              <tr
                key={row.team_id}
                className={`border-b border-pitch-200/70 last:border-0 ${
                  row.touched
                    ? "matchday-standing-flash border-l-4 border-l-pitch-600 bg-[#dce8d4] text-pitch-950"
                    : "border-l-4 border-l-transparent text-pitch-950"
                }`}
              >
                <td className="px-2 py-2 tabular-nums text-pitch-800">
                  {row.position}
                </td>
                <td
                  className={`px-2 py-2 font-medium text-pitch-950 ${
                    row.touched ? "font-semibold" : ""
                  }`}
                >
                  {row.team_name}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {row.goals_for}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {row.goals_against}
                </td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">
                  {row.points}
                </td>
                <td
                  className={`px-2 py-2 text-right font-mono text-xs tabular-nums ${
                    row.positionDelta > 0
                      ? "text-pitch-700"
                      : row.positionDelta < 0
                        ? "text-red-700"
                        : "text-pitch-400"
                  }`}
                >
                  {delta ?? "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
