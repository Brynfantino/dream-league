import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { RecordsView } from "@/components/history/records-view";
import { loadRecords } from "@/lib/league/load-records";

type RecordsTabPageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function RecordsTabPage({ params }: RecordsTabPageProps) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-pitch-800">
        The Dream League Record Book — standout achievements, extreme
        performances, and historical milestones.
      </p>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading records…</p>}
      >
        <RecordsContent params={params} />
      </Suspense>
    </div>
  );
}

async function RecordsContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const result = await loadRecords(leagueSlug);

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
        Could not load records: {result.message}
      </p>
    );
  }

  return <RecordsView data={result.data} />;
}
