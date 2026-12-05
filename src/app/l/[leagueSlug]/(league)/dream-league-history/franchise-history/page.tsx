import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { FranchiseHistoryView } from "@/components/history/franchise-history-view";
import { loadFranchiseHistory } from "@/lib/league/load-franchise-history";

type PageProps = {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ franchise?: string; season?: string }>;
};

export default function FranchiseHistoryPage({
  params,
  searchParams,
}: PageProps) {
  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950 sm:text-3xl">
          Franchise History
        </h2>
        <p className="text-sm text-pitch-800">
          A historical snapshot of any Dream League franchise in a chosen
          season — squad, transfers, finish, and honours. Read-only.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading franchise history…</p>
        }
      >
        <FranchiseHistoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function FranchiseHistoryContent({
  params,
  searchParams,
}: {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ franchise?: string; season?: string }>;
}) {
  const { leagueSlug } = await params;
  const query = await searchParams;
  const result = await loadFranchiseHistory(
    query.franchise ?? null,
    query.season ?? null,
    leagueSlug,
  );

  if (result.status === "unconfigured") {
    return (
      <p className="text-sm text-pitch-700">
        {SUPABASE_UNCONFIGURED_HINT}
      </p>
    );
  }

  if (result.status === "no_data") {
    return (
      <p className="text-sm text-pitch-700">
        No franchise seasons found. Import historical seasons to browse
        campaigns.
      </p>
    );
  }

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load franchise history: {result.message}
      </p>
    );
  }

  return (
    <FranchiseHistoryView
      franchises={result.franchises}
      seasons={result.seasons}
      selectedFranchiseId={result.selected_franchise_id}
      selectedSeasonId={result.selected_season_id}
      snapshot={result.snapshot}
    />
  );
}
