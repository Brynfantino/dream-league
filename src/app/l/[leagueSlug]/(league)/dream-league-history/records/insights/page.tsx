import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { InsightsView } from "@/components/history/insights-view";
import { loadInsights } from "@/lib/league/load-insights";

export default function InsightsTabPage() {
  return (
    <Suspense
      fallback={<p className="text-sm text-pitch-700">Loading insights…</p>}
    >
      <InsightsContent />
    </Suspense>
  );
}

async function InsightsContent() {
  const result = await loadInsights();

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
