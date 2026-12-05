import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { InsightsView } from "@/components/history/insights-view";
import { loadInsights } from "@/lib/league/load-insights";

type InsightsTabPageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function InsightsTabPage({ params }: InsightsTabPageProps) {
  return (
    <Suspense
      fallback={<p className="text-sm text-pitch-700">Loading insights…</p>}
    >
      <InsightsContent params={params} />
    </Suspense>
  );
}

async function InsightsContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const result = await loadInsights(leagueSlug);

  if (result.status === "unconfigured") {
    return (
      <p className="text-sm text-pitch-700">
        {SUPABASE_UNCONFIGURED_HINT}
      </p>
    );
  }

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load insights: {result.message}
      </p>
    );
  }

  return <InsightsView data={result.data} />;
}
