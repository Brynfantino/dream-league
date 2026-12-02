"use client";

import { useEffect, useState, useEffectEvent } from "react";

import type { MatchdayLiveEvent } from "@/lib/matchday/types";

type FeedResponse = {
  ok: boolean;
  seasonLabel: string;
  ownership: { outfield: number; goalkeepers: number };
  counts: { total: number; goals: number; conceded: number };
  live: boolean;
  events: MatchdayLiveEvent[];
};

function eventTone(type: MatchdayLiveEvent["event_type"]): string {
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
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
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

  async function runSimulate() {
    setSimulateBusy(true);
    try {
      await fetch("/api/matchday/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenario: "sample" }),
      });
      await refresh();
    } finally {
      setSimulateBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-none border-y border-pitch-200 bg-gradient-to-br from-pitch-900 via-pitch-800 to-pitch-950 px-5 py-8 text-pitch-50 sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(243,226,192,0.25), transparent 45%), radial-gradient(circle at 80% 0%, rgba(156,188,143,0.2), transparent 40%)",
          }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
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
              Goals that matter for Dream League — owned scorers and owned
              goalkeeper clubs — as they land on matchday.
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="text-xs uppercase tracking-[0.2em] text-pitch-300">
              Today
            </p>
            <p className="font-display text-3xl tracking-wide text-white">
              {data.counts.goals} GF · {data.counts.conceded} GA
            </p>
            <p className="text-xs text-pitch-300">
              {data.ownership.outfield} outfield · {data.ownership.goalkeepers}{" "}
              GK clubs tracked
              {status === "refreshing"
                ? " · refreshing…"
                : status === "error"
                  ? " · refresh failed"
                  : " · updates each minute"}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl tracking-wide text-pitch-950">
            Live feed
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-md border border-pitch-300 bg-white/70 px-3 py-1.5 text-sm text-pitch-800 transition hover:border-pitch-600"
            >
              Refresh now
            </button>
            {allowSimulate ? (
              <button
                type="button"
                disabled={simulateBusy}
                onClick={() => void runSimulate()}
                className="rounded-md border border-pitch-700 bg-pitch-900 px-3 py-1.5 text-sm text-pitch-50 transition hover:bg-pitch-800 disabled:opacity-60"
              >
                {simulateBusy ? "Adding…" : "Add sample events"}
              </button>
            ) : null}
          </div>
        </div>

        {data.events.length === 0 ? (
          <p className="border-l-4 border-pitch-300 py-3 pl-4 text-sm text-pitch-700">
            No Matchday events yet. When Goal API posts `goal.scored` to{" "}
            <code className="font-mono text-xs">/api/webhooks/goal-api</code>,
            Dream League–relevant goals will appear here. Use sample events to
            preview the feed.
          </p>
        ) : (
          <ol className="space-y-0 divide-y divide-pitch-200/80 border-y border-pitch-200/80">
            {data.events.map((event, index) => (
              <li
                key={event.id}
                className={`matchday-feed-item border-l-4 py-3 pl-4 pr-2 ${eventTone(event.event_type)}`}
                style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-pitch-950">{event.headline}</p>
                  <time className="font-mono text-xs text-pitch-600">
                    {formatTime(event.occurred_at)}
                    {event.minute ? ` · ${event.minute}'` : ""}
                  </time>
                </div>
                {event.detail ? (
                  <p className="mt-1 text-sm text-pitch-700">{event.detail}</p>
                ) : null}
                <p className="mt-1 text-xs uppercase tracking-wide text-pitch-500">
                  {event.event_type.replaceAll("_", " ")}
                  {event.dream_league_team
                    ? ` · ${event.dream_league_team}`
                    : ""}
                  {event.league_name ? ` · ${event.league_name}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
