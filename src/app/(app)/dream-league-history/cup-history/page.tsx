import { Suspense } from "react";

import { CupHistoryView } from "@/components/cup/cup-history-view";
import { loadCupHistory } from "@/lib/league/load-cup-history";

type PageProps = {
  searchParams: Promise<{ season?: string }>;
};

/**
 * Cup History — archived Dream League Cup brackets for the last seven seasons.
 * Live competition stays on Cup Centre (active season only).
 */
export default function CupHistoryPage({ searchParams }: PageProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Cup History
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Archived Dream League Cup brackets and holders from the last seven
          seasons. Same bracket layout as Cup Centre — weekend scores as net
          points (GF−GA), replays nested on the primary tie.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading cup history…</p>}
      >
        <CupHistoryContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CupHistoryContent({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const result = await loadCupHistory(params.season ?? null);

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load Cup History: {result.message}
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
