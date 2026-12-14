"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, useEffectEvent } from "react";

import { useLeagueSlug } from "@/lib/league/league-slug-context";
import { leaguePath } from "@/lib/league/paths";
import { teamBadgeUrlForTeamName } from "@/lib/league/team-badges";
import {
  eventLondonDateKey,
  formatEventWeekday,
  formatFeedDayHeading,
} from "@/lib/matchday/gameweek";
import type {
  EventConsequence,
  FranchiseDaySummary,
  LiveStandingRow,
  PublicEnrichedMatchdayEvent,
} from "@/lib/matchday/live-standings";
import type { GameweekTrackerPayload } from "@/lib/matchday/load-gameweek-tracker";

type FeedResponse = GameweekTrackerPayload;

function eventTone(type: PublicEnrichedMatchdayEvent["event_type"]): string {
  switch (type) {
    case "outfield_goal":
      return "border-l-pitch-600";
    case "gk_conceded":
      return "border-l-red-700";
    case "cup_update":
      return "border-l-amber-500";
    case "goal_disallowed":
      return "border-l-stone-500";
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

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function pointsDeltaLabel(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return String(delta);
  return "0";
}

function groupFeedByLondonDay(
  events: PublicEnrichedMatchdayEvent[],
): { dateKey: string; heading: string; events: PublicEnrichedMatchdayEvent[] }[] {
  const sections: {
    dateKey: string;
    heading: string;
    events: PublicEnrichedMatchdayEvent[];
  }[] = [];

  for (const event of events) {
    const dateKey = eventLondonDateKey(event.occurred_at);
    const last = sections[sections.length - 1];
    if (last && last.dateKey === dateKey) {
      last.events.push(event);
      continue;
    }
    sections.push({
      dateKey,
      heading: formatFeedDayHeading(event.occurred_at),
      events: [event],
    });
  }

  return sections;
}

function GameweekNav({
  label,
  isCurrent,
  olderId,
  newerId,
  onNavigate,
}: {
  label: string;
  isCurrent: boolean;
  olderId: string | null;
  newerId: string | null;
  onNavigate: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        disabled={!olderId}
        onClick={() => olderId && onNavigate(olderId)}
        className="border border-pitch-500/80 px-2.5 py-1 text-xs uppercase tracking-wide text-pitch-100 transition hover:border-[#f3e2c0] disabled:opacity-40"
      >
        Older
      </button>
      <p className="text-sm text-[#f3e2c0]">
        {label}
        {isCurrent ? " · current" : ""}
      </p>
      <button
        type="button"
        disabled={!newerId}
        onClick={() => newerId && onNavigate(newerId)}
        className="border border-pitch-500/80 px-2.5 py-1 text-xs uppercase tracking-wide text-pitch-100 transition hover:border-[#f3e2c0] disabled:opacity-40"
      >
        Newer
      </button>
      {!isCurrent ? (
        <button
          type="button"
          onClick={() => onNavigate("")}
          className="text-xs uppercase tracking-wide text-pitch-200 underline-offset-2 hover:text-white hover:underline"
        >
          Jump to current
        </button>
      ) : null}
    </div>
  );
}

export function MatchdayCentreView({
  initial,
  allowSimulate = false,
}: {
  initial: FeedResponse;
  allowSimulate?: boolean;
}) {
  const router = useRouter();
  const leagueSlug = useLeagueSlug();
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState<"idle" | "refreshing" | "error">("idle");
  const [simulateBusy, setSimulateBusy] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);

  useEffect(() => {
    setData(initial);
  }, [initial]);

  const refresh = useEffectEvent(async () => {
    setStatus("refreshing");
    try {
      const params = new URLSearchParams();
      params.set("league", leagueSlug);
      const gw = data.gameweek?.id;
      if (gw) params.set("gw", gw);
      const res = await fetch(`/api/matchday/events?${params}`, {
        cache: "no-store",
      });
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

  function goToGameweek(id: string) {
    const href = id
      ? leaguePath(leagueSlug, `/matchday-centre?gw=${encodeURIComponent(id)}`)
      : leaguePath(leagueSlug, "/matchday-centre");
    router.replace(href);
  }

  const standings = data.standings ?? [];
  const events = data.events ?? [];
  const franchiseDays = data.franchiseDays ?? [];
  const topMovers = data.topMovers ?? [];
  const selected =
    selectedTeam == null
      ? null
      : (franchiseDays.find(
          (f) => f.teamName.toUpperCase() === selectedTeam.toUpperCase(),
        ) ?? null);
  const feedSections = groupFeedByLondonDay(events);
  const nearby = data.nearbyGameweeks ?? [];
  const currentIndex = nearby.findIndex((week) => week.id === data.gameweek.id);
  const older = currentIndex >= 0 ? nearby[currentIndex - 1] : null;
  const newer = currentIndex >= 0 ? nearby[currentIndex + 1] : null;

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
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <p className="font-display text-4xl tracking-wide text-[#f3e2c0] sm:text-5xl">
              {data.leagueName ?? "League"}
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
                {data.live ? "LIVE" : data.gameweek.isCurrent ? "WAITING" : "ARCHIVE"}
              </span>
              <span className="text-sm text-pitch-200">{data.seasonLabel}</span>
            </div>
            <p className="max-w-xl text-sm leading-relaxed text-pitch-100">
              Gameweek totals and provisional table for{" "}
              {data.gameweek.rangeLabel}. New week every Tuesday — older weeks
              stay available to browse.
            </p>
            <GameweekNav
              label={data.gameweek.rangeLabel}
              isCurrent={data.gameweek.isCurrent}
              olderId={older?.id ?? null}
              newerId={newer?.id ?? null}
              onNavigate={goToGameweek}
            />
          </div>

          <div className="grid w-full max-w-xl grid-cols-2 gap-4 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-5">
            <Stat label="Goals scored" value={String(data.counts.goals)} />
            <Stat label="Goals conceded" value={String(data.counts.conceded)} />
            <TopMoversStat
              movers={topMovers}
              onSelect={(team) => setSelectedTeam(team)}
            />
          </div>
        </div>

        <FranchiseRondels
          franchises={franchiseDays}
          selectedTeam={selectedTeam}
          onSelect={(team) =>
            setSelectedTeam((prev) =>
              prev?.toUpperCase() === team.toUpperCase() ? null : team,
            )
          }
        />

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
            : " · this week on official standings"}
        </p>
      </section>

      {selected ? (
        <FranchiseDayPanel
          franchise={selected}
          onClose={() => setSelectedTeam(null)}
        />
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(17rem,0.85fr)] lg:items-start">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl tracking-wide text-pitch-950">
                Gameweek feed
              </h2>
              <p className="mt-1 text-sm text-pitch-700">
                Football days grouped clearly. Consequences sit under each
                moment.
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
              {data.gameweek.isCurrent
                ? `Waiting for the next ${data.leagueName} goal this gameweek. When one of your players scores, their name lands here first.`
                : `No ${data.leagueName} events were recorded in this gameweek.`}
            </p>
          ) : (
            <div className="space-y-6">
              {feedSections.map((section) => (
                <section key={section.dateKey} className="space-y-2">
                  <h3 className="border-b border-pitch-300 pb-1 font-display text-lg tracking-wide text-pitch-800">
                    {section.heading}
                  </h3>
                  <ol className="divide-y divide-pitch-200/80">
                    {section.events.map((event, index) => (
                      <FeedItem key={event.id} event={event} index={index} />
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-3 lg:sticky lg:top-6">
          <div>
            <h2 className="font-display text-2xl tracking-wide text-pitch-950">
              Gameweek standings
            </h2>
            <p className="mt-1 text-sm text-pitch-700">
              Official table plus this gameweek&apos;s moments — resets when the
              next Tuesday opens.
            </p>
          </div>
          <LiveStandingsTable
            leagueName={data.leagueName}
            rows={standings}
            selectedTeam={selectedTeam}
            onSelectTeam={(team) => setSelectedTeam(team)}
          />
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

function TopMoversStat({
  movers,
  onSelect,
}: {
  movers: FranchiseDaySummary[];
  onSelect: (team: string) => void;
}) {
  return (
    <div className="col-span-2 sm:col-span-1">
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-300">
        Top movers
      </p>
      {movers.length === 0 ? (
        <p className="mt-1 text-sm text-pitch-200">No points swings yet</p>
      ) : (
        <ol className="mt-1 space-y-1">
          {movers.map((mover, index) => (
            <li key={mover.teamName}>
              <button
                type="button"
                onClick={() => onSelect(mover.teamName)}
                className="group flex w-full items-baseline justify-between gap-3 text-left transition hover:text-[#f3e2c0]"
              >
                <span className="min-w-0 truncate font-display text-base tracking-wide text-white group-hover:text-[#f3e2c0]">
                  <span className="mr-1.5 font-mono text-xs text-pitch-300">
                    {index + 1}.
                  </span>
                  {mover.teamName}
                </span>
                <span
                  className={`shrink-0 font-mono text-sm tabular-nums ${
                    mover.pointsDelta > 0
                      ? "text-emerald-300"
                      : mover.pointsDelta < 0
                        ? "text-red-300"
                        : "text-pitch-300"
                  }`}
                >
                  {pointsDeltaLabel(mover.pointsDelta)} pts
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function FranchiseRondels({
  franchises,
  selectedTeam,
  onSelect,
}: {
  franchises: FranchiseDaySummary[];
  selectedTeam: string | null;
  onSelect: (team: string) => void;
}) {
  if (franchises.length === 0) return null;

  return (
    <div className="relative mt-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-300">
            Gameweek pulse
          </p>
          <p className="mt-1 text-sm text-pitch-200">
            Crests gaining and losing points right now.
          </p>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-5">
        {franchises.map((franchise) => {
          const active =
            selectedTeam?.toUpperCase() === franchise.teamName.toUpperCase();
          const positive = franchise.pointsDelta > 0;
          const negative = franchise.pointsDelta < 0;
          const crestUrl = teamBadgeUrlForTeamName(franchise.teamName);
          return (
            <li key={franchise.teamName}>
              <button
                type="button"
                onClick={() => onSelect(franchise.teamName)}
                aria-pressed={active}
                aria-label={`${franchise.teamName}, ${pointsDeltaLabel(franchise.pointsDelta)} points today`}
                title={franchise.teamName}
                className={`group flex w-[4.75rem] flex-col items-center gap-2 text-center transition ${
                  active ? "opacity-100" : "opacity-95 hover:opacity-100"
                }`}
              >
                <span className="relative block">
                  <span
                    className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-[3px] bg-pitch-100 shadow-[0_8px_18px_rgba(0,0,0,0.28)] transition ${
                      active
                        ? "border-[#f3e2c0] ring-2 ring-[#f3e2c0]/40"
                        : positive
                          ? "border-emerald-400"
                          : negative
                            ? "border-red-400"
                            : "border-pitch-400"
                    }`}
                  >
                    {crestUrl ? (
                      <Image
                        src={crestUrl}
                        alt=""
                        fill
                        className="object-contain p-1.5"
                        sizes="56px"
                      />
                    ) : (
                      <span className="font-display text-sm tracking-wide text-pitch-800">
                        {franchise.initials}
                      </span>
                    )}
                  </span>
                  <span
                    className={`absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold tabular-nums shadow ${
                      positive
                        ? "bg-emerald-400 text-pitch-950"
                        : negative
                          ? "bg-red-500 text-white"
                          : "bg-pitch-500 text-pitch-50"
                    }`}
                  >
                    {pointsDeltaLabel(franchise.pointsDelta)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FranchiseDayPanel({
  franchise,
  onClose,
}: {
  franchise: FranchiseDaySummary;
  onClose: () => void;
}) {
  const crestUrl = teamBadgeUrlForTeamName(franchise.teamName);

  return (
    <section
      className="matchday-feed-item border-y border-pitch-300 bg-[#f7f4ec] px-5 py-5 sm:px-6"
      aria-label={`${franchise.teamName} game day summary`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-4">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-pitch-300 bg-pitch-100">
            {crestUrl ? (
              <Image
                src={crestUrl}
                alt=""
                fill
                className="object-contain p-1.5"
                sizes="64px"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-display text-lg tracking-wide text-pitch-800">
                {franchise.initials}
              </span>
            )}
          </div>
          <div className="min-w-0">
          <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-500">
            Game day summary
          </p>
          <h2 className="font-display text-3xl tracking-wide text-pitch-950">
            {franchise.teamName}
          </h2>
          <p className="mt-1 text-sm tabular-nums text-pitch-700">
            {franchise.positionBefore != null && franchise.positionAfter != null
              ? `Day ${ordinal(franchise.positionBefore)} → ${ordinal(franchise.positionAfter)}`
              : "Position n/a"}
            <span className="mx-1.5 text-pitch-400">·</span>
            <span
              className={
                franchise.pointsDelta > 0
                  ? "text-pitch-800"
                  : franchise.pointsDelta < 0
                    ? "text-red-800"
                    : "text-pitch-600"
              }
            >
              {pointsDeltaLabel(franchise.pointsDelta)} pts today
            </span>
          </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border border-pitch-300 bg-white/70 px-3 py-1.5 text-sm text-pitch-800 transition hover:border-pitch-600"
        >
          Close
        </button>
      </div>

      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
            Goals scored · {franchise.goalsFor}
          </p>
          {franchise.scorers.length === 0 ? (
            <p className="mt-2 text-sm text-pitch-600">No scorers yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {franchise.scorers.map((scorer, index) => (
                <li
                  key={`${scorer.playerName}-${scorer.occurredOn}-${index}`}
                  className="text-sm text-pitch-900"
                >
                  <span aria-hidden className="mr-1.5">
                    ⚽
                  </span>
                  <span className="font-medium">
                    {scorer.playerName.toUpperCase()}
                  </span>
                  {scorer.club ? (
                    <span className="text-pitch-600"> · {scorer.club}</span>
                  ) : null}
                  {scorer.occurredOn ? (
                    <span className="font-mono text-xs text-pitch-500">
                      {" "}
                      · {formatEventWeekday(scorer.occurredOn)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-500">
            Goals conceded · {franchise.goalsAgainst}
          </p>
          {franchise.concessions.length === 0 ? (
            <p className="mt-2 text-sm text-pitch-600">No concessions yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {franchise.concessions.map((row, index) => (
                <li
                  key={`${row.goalkeeperClub}-${row.occurredOn}-${index}`}
                  className="text-sm text-pitch-900"
                >
                  <span aria-hidden className="mr-1.5">
                    🧤
                  </span>
                  <span className="font-medium">
                    {row.goalkeeperClub.toUpperCase()}
                  </span>
                  {row.occurredOn ? (
                    <span className="font-mono text-xs text-pitch-500">
                      {" "}
                      · {formatEventWeekday(row.occurredOn)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function FeedItem({
  event,
  index,
}: {
  event: PublicEnrichedMatchdayEvent;
  index: number;
}) {
  const timeLabel = (
    <time className="shrink-0 font-mono text-xs text-pitch-600">
      {formatTime(event.occurred_at)}
      {event.minute ? ` · ${event.minute}'` : ""}
    </time>
  );

  if (event.event_type === "outfield_goal") {
    return (
      <li
        className={`matchday-feed-item border-l-4 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)} ${
          event.overturned ? "opacity-55" : ""
        }`}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
      >
        <div className="flex items-start justify-between gap-3">
          <p
            className={`font-display text-[1.55rem] leading-none tracking-wide text-pitch-950 sm:text-[1.75rem] ${
              event.overturned ? "line-through decoration-stone-400" : ""
            }`}
          >
            <span aria-hidden className="mr-2 text-[1.25rem] sm:text-[1.4rem]">
              ⚽
            </span>
            {(event.player_name ?? "UNKNOWN").toUpperCase()}
          </p>
          {timeLabel}
        </div>
        {event.player_club ? (
          <p className="mt-1.5 text-sm text-pitch-700">{event.player_club}</p>
        ) : null}
        {event.dream_league_team ? (
          <p className="mt-0.5 font-display text-lg tracking-wide text-pitch-900">
            {event.dream_league_team}{" "}
            <span className="text-pitch-700">+1</span>
          </p>
        ) : null}
        {event.overturned ? (
          <p className="mt-2 text-sm uppercase tracking-[0.14em] text-stone-600">
            Later ruled out
          </p>
        ) : (
          <EventImplication consequence={event.consequence} kind="gf" />
        )}
      </li>
    );
  }

  if (event.event_type === "gk_conceded") {
    return (
      <li
        className={`matchday-feed-item border-l-4 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)} ${
          event.overturned ? "opacity-55" : ""
        }`}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
      >
        <div className="flex items-start justify-between gap-3">
          <p
            className={`font-display text-[1.55rem] leading-none tracking-wide text-pitch-950 sm:text-[1.75rem] ${
              event.overturned ? "line-through decoration-stone-400" : ""
            }`}
          >
            <span aria-hidden className="mr-2 text-[1.25rem] sm:text-[1.4rem]">
              🧤
            </span>
            {(event.goalkeeper_club ?? "UNKNOWN CLUB").toUpperCase()}
          </p>
          {timeLabel}
        </div>
        {event.dream_league_team ? (
          <p className="mt-1.5 font-display text-lg tracking-wide text-pitch-900">
            {event.dream_league_team}{" "}
            <span className="text-red-800">−1</span>
          </p>
        ) : (
          <p className="mt-1.5 text-sm uppercase tracking-[0.14em] text-red-800">
            Conceded
          </p>
        )}
        {event.overturned ? (
          <p className="mt-2 text-sm uppercase tracking-[0.14em] text-stone-600">
            Later ruled out
          </p>
        ) : (
          <EventImplication consequence={event.consequence} kind="ga" />
        )}
      </li>
    );
  }

  if (event.event_type === "goal_disallowed") {
    return (
      <li
        className={`matchday-feed-item border-l-4 bg-stone-100/70 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)}`}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-[1.55rem] leading-none tracking-wide text-stone-900 sm:text-[1.75rem]">
            <span aria-hidden className="mr-2 text-[1.25rem] sm:text-[1.4rem]">
              ❌
            </span>
            GOAL DISALLOWED
          </p>
          {timeLabel}
        </div>
        {event.detail ? (
          <p className="mt-1.5 text-sm text-stone-700">{event.detail}</p>
        ) : null}
        {event.dream_league_team ? (
          <p className="mt-1 font-display text-lg tracking-wide text-stone-900">
            {event.dream_league_team}{" "}
            <span className="text-stone-700">restored</span>
          </p>
        ) : null}
        <EventImplication
          consequence={event.consequence}
          kind={
            event.consequence?.kind === "gf_reversed" ||
            event.consequence?.kind === "gf"
              ? "gf"
              : "ga"
          }
        />
      </li>
    );
  }

  if (event.event_type === "cup_update") {
    return (
      <li
        className={`matchday-feed-item border-l-4 bg-amber-50/40 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)}`}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-[1.55rem] leading-none tracking-wide text-pitch-950 sm:text-[1.75rem]">
            <span aria-hidden className="mr-2 text-[1.25rem] sm:text-[1.4rem]">
              🏆
            </span>
            CUP UPDATE
          </p>
          {timeLabel}
        </div>
        {event.league_name ? (
          <p className="mt-1.5 text-sm uppercase tracking-[0.14em] text-amber-900">
            {event.league_name}
          </p>
        ) : null}
        {event.fixture_label ? (
          <p className="mt-1 font-display text-lg tracking-wide text-pitch-900">
            {event.fixture_label}
          </p>
        ) : null}
        {event.detail ? (
          <p className="mt-1.5 text-sm font-medium text-amber-950">
            {event.detail}
          </p>
        ) : null}
      </li>
    );
  }

  return (
    <li
      className={`matchday-feed-item border-l-4 py-3.5 pl-4 pr-2 ${eventTone(event.event_type)}`}
      style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-xl tracking-wide text-pitch-950">
          {event.headline}
        </p>
        {timeLabel}
      </div>
      {event.detail ? (
        <p className="mt-1 text-sm text-pitch-700">{event.detail}</p>
      ) : null}
      <p className="mt-3 text-sm text-pitch-600">
        No table change yet — waiting on league goals.
      </p>
    </li>
  );
}

function EventImplication({
  consequence,
  kind,
}: {
  consequence: EventConsequence | null;
  kind: "gf" | "ga";
}) {
  if (!consequence) {
    return (
      <p className="mt-2 text-sm text-pitch-600">
        Standings impact unavailable for this franchise.
      </p>
    );
  }

  const climbed = consequence.positionAfter < consequence.positionBefore;
  const dropped = consequence.positionAfter > consequence.positionBefore;
  const arrow = climbed ? "↑" : dropped ? "↓" : "→";
  const tone = kind === "gf" ? "text-pitch-700" : "text-red-800";

  return (
    <p className={`mt-2 text-sm tabular-nums ${tone}`}>
      <span className="mr-1.5 font-mono" aria-hidden>
        {arrow}
      </span>
      {ordinal(consequence.positionBefore)} →{" "}
      {ordinal(consequence.positionAfter)}
      <span className="mx-1.5 text-pitch-400">·</span>
      {consequence.pointsBefore} → {consequence.pointsAfter} pts
    </p>
  );
}

function LiveStandingsTable({
  leagueName,
  rows,
  selectedTeam,
  onSelectTeam,
}: {
  leagueName: string;
  rows: LiveStandingRow[];
  selectedTeam: string | null;
  onSelectTeam: (team: string) => void;
}) {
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
          Live provisional {leagueName} standings including this gameweek&apos;s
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
            const selected =
              selectedTeam?.toUpperCase() === row.team_name.toUpperCase();
            return (
              <tr
                key={row.team_id}
                className={`border-b border-pitch-200/70 last:border-0 ${
                  selected
                    ? "border-l-4 border-l-[#b7a16a] bg-[#f3e2c0]/70"
                    : row.touched
                      ? "matchday-standing-flash border-l-4 border-l-pitch-600 bg-[#dce8d4] text-pitch-950"
                      : "border-l-4 border-l-transparent text-pitch-950"
                }`}
              >
                <td className="px-2 py-2 tabular-nums text-pitch-800">
                  {row.position}
                </td>
                <td className="px-2 py-2 font-medium text-pitch-950">
                  {row.touched ? (
                    <button
                      type="button"
                      onClick={() => onSelectTeam(row.team_name)}
                      className="text-left underline-offset-2 hover:underline"
                    >
                      {row.team_name}
                    </button>
                  ) : (
                    row.team_name
                  )}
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
