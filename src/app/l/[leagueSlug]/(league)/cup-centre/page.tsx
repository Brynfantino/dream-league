import { Suspense } from "react";

import { CupCentreView } from "@/components/cup/cup-centre-view";
import { buildCupCentreEmptyShell } from "@/lib/league/cup-centre-demo";
import { loadCupCentre } from "@/lib/league/load-cup-centre";

type CupCentrePageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function CupCentrePage({ params }: CupCentrePageProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Cup Centre
        </h1>
        <p className="text-base text-pitch-800">
          Living cup competition — who you play, how you reach the Final, and
          who progressed. Bracket first.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading cup…</p>}
      >
        <CupCentreContent params={params} />
      </Suspense>
    </div>
  );
}

async function CupCentreContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const result = await loadCupCentre(leagueSlug);

  if (result.status === "unconfigured") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-pitch-700">
          Supabase is not configured. You can still use{" "}
          <strong className="font-medium">Preview competition</strong> to review
          the living bracket in the browser.
        </p>
        <CupCentreView data={buildCupCentreEmptyShell()} />
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-pitch-700">
          Could not load live Cup Centre: {result.message}. Preview local draw
          still works below.
        </p>
        <CupCentreView data={buildCupCentreEmptyShell()} />
      </div>
    );
  }

  return <CupCentreView data={result.data} />;
}
