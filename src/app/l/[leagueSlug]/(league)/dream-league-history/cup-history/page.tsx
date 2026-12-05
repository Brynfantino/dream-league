import { Suspense } from "react";

import { CupHistoryView } from "@/components/cup/cup-history-view";
import { loadCupHistory } from "@/lib/league/load-cup-history";

type PageProps = {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ season?: string }>;
};

/**
 * Cup History — archived Dream League Cup brackets for this community.
 * Live competition stays on Cup Centre (active season only).
 */
export default function CupHistoryPage({ params, searchParams }: PageProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Cup History
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Archived Dream League Cup brackets and holders for this community.
          Same bracket layout as Cup Centre — weekend scores as net points
          (GF−GA), with goals scored/conceded when recovered from the sheet;
          replays nested on the primary tie.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading cup history…</p>}
      >
        <CupHistoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CupHistoryContent({
  params,
  searchParams,
}: {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ season?: string }>;
}) {
  const { leagueSlug } = await params;
  const query = await searchParams;
  const result = await loadCupHistory(query.season ?? null, leagueSlug);

  if (result.status === "error" || result.status === "empty") {
    return (
      <p className="text-sm text-pitch-700">
        {result.status === "error"
          ? `Could not load Cup History: ${result.message}`
          : result.message}
      </p>
    );
  }

  return (
    <CupHistoryView
      seasons={result.seasons}
      selectedId={result.selectedId}
      winner={result.winner}
      winnerLinkTeamId={result.winner_link_team_id}
      data={result.data}
    />
  );
}
