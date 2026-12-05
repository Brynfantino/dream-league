import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { getActiveFranchise } from "@/lib/league/active-franchise";
import { getLeagueBySlug } from "@/lib/league/leagues";
import { loadLeagueTable } from "@/lib/league/load-league-table";
import { loadTeamPage } from "@/lib/league/load-team-page";
import { leaguePath } from "@/lib/league/paths";
import { teamPageHref } from "@/lib/league/team-links";
import { getSessionUser } from "@/lib/supabase/auth";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

export default function DashboardPage({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  return (
    <Suspense
      fallback={<p className="text-sm text-pitch-700">Loading dashboard…</p>}
    >
      <DashboardContent params={params} />
    </Suspense>
  );
}

async function DashboardContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  await connection();
  const { leagueSlug } = await params;
  const league = await getLeagueBySlug(leagueSlug);
  const leagueName = league?.name ?? "League";

  const session = await getSessionUser();
  const active = await getActiveFranchise();
  const franchiseForLeague =
    active?.leagueSlug === leagueSlug ? active : null;

  const table = await loadLeagueTable(leagueSlug);
  const teamResult = franchiseForLeague
    ? await loadTeamPage(franchiseForLeague.teamId, leagueSlug)
    : null;

  const detail =
    teamResult?.status === "ok" ? teamResult.detail : null;
  const seasonName =
    table.status === "ok"
      ? table.season.name
      : teamResult?.status === "ok"
        ? teamResult.season.name
        : null;

  const topRows =
    table.status === "ok" ? table.rows.slice(0, 5) : [];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          {leagueName}
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          {franchiseForLeague && detail
            ? `You're in as ${detail.team.name}${seasonName ? ` · ${seasonName}` : ""}.`
            : session
              ? "Browse this league, or select a franchise to personalise your home."
              : "Public league site — sign in and select a franchise to manage your team."}
        </p>
      </header>

      {table.status === "unconfigured" ? (
        <p className="text-sm text-pitch-700">{SUPABASE_UNCONFIGURED_HINT}</p>
      ) : null}

      {franchiseForLeague && detail ? (
        <section className="space-y-4 border border-pitch-300 bg-pitch-50/70 px-5 py-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-pitch-600">
                Your franchise
              </p>
              <h2 className="font-display text-2xl tracking-wide text-pitch-950">
                {detail.team.name}
              </h2>
              <p className="text-sm text-pitch-700">
                {detail.managers.join(", ") || "Manager"}
              </p>
            </div>
            <Link
              href={teamPageHref(detail.team.id, leagueSlug)}
              className="shrink-0 rounded-md bg-pitch-900 px-4 py-2 text-sm font-medium text-white hover:bg-pitch-800"
            >
              Open team page
            </Link>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Position" value={String(detail.league_position)} />
            <Stat label="Points" value={String(detail.league_points)} />
            <Stat label="Goals for" value={String(detail.goals_for)} />
            <Stat label="Goals against" value={String(detail.goals_against)} />
          </dl>
        </section>
      ) : session ? (
        <section className="space-y-3 border-l-4 border-pitch-600 py-2 pl-4">
          <p className="text-sm text-pitch-800">
            No franchise selected for this league yet.
          </p>
          <Link
            href="/select-franchise"
            className="inline-flex rounded-md bg-pitch-900 px-4 py-2 text-sm font-medium text-white hover:bg-pitch-800"
          >
            Select franchise
          </Link>
        </section>
      ) : (
        <section className="space-y-3 border-l-4 border-pitch-600 py-2 pl-4">
          <p className="text-sm text-pitch-800">
            League pages are public to browse. Sign in to enter as a manager.
          </p>
          <Link
            href="/login?next=/select-franchise"
            className="inline-flex rounded-md bg-pitch-900 px-4 py-2 text-sm font-medium text-white hover:bg-pitch-800"
          >
            Sign in
          </Link>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl tracking-wide text-pitch-950">
            League table
          </h2>
          <Link
            href={leaguePath(leagueSlug, "/league-table")}
            className="text-sm font-medium text-pitch-800 underline hover:text-pitch-950"
          >
            Full table
          </Link>
        </div>
        {table.status === "ok" && topRows.length > 0 ? (
          <div className="overflow-x-auto border border-pitch-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-pitch-100 text-xs uppercase tracking-wide text-pitch-600">
                <tr>
                  <th className="px-3 py-2">Pos</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2 text-right">GF</th>
                  <th className="px-3 py-2 text-right">GA</th>
                  <th className="px-3 py-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {topRows.map((row) => {
                  const highlight =
                    detail && row.team_id === detail.team.id;
                  return (
                    <tr
                      key={row.team_id}
                      className={`border-t border-pitch-200 ${
                        highlight ? "bg-pitch-100/80 font-medium" : ""
                      }`}
                    >
                      <td className="px-3 py-2 tabular-nums">{row.position}</td>
                      <td className="px-3 py-2">
                        <Link
                          href={teamPageHref(row.team_id, leagueSlug)}
                          className="underline-offset-2 hover:underline"
                        >
                          {row.team_name}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.goals_for}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.goals_against}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : table.status === "no_active_season" ? (
          <p className="text-sm text-pitch-700">No active season for this league.</p>
        ) : table.status === "error" ? (
          <p className="text-sm text-pitch-700">{table.message}</p>
        ) : table.status !== "unconfigured" ? (
          <p className="text-sm text-pitch-700">Standings will appear once teams and goals are in.</p>
        ) : null}
      </section>

      <nav className="flex flex-wrap gap-3 text-sm">
        <DashLink href={leaguePath(leagueSlug, "/matchday-centre")}>
          Gameweek Tracker
        </DashLink>
        <DashLink href={leaguePath(leagueSlug, "/transfer-centre")}>
          Transfer Centre
        </DashLink>
        <DashLink href={leaguePath(leagueSlug, "/cup-centre")}>
          Cup Centre
        </DashLink>
        <DashLink href={leaguePath(leagueSlug, "/player-directory")}>
          Player Directory
        </DashLink>
      </nav>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-pitch-600">{label}</dt>
      <dd className="mt-0.5 font-display text-2xl tabular-nums text-pitch-950">
        {value}
      </dd>
    </div>
  );
}

function DashLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="rounded-md border border-pitch-300 px-3 py-1.5 font-medium text-pitch-900 hover:bg-pitch-100"
    >
      {children}
    </Link>
  );
}
