import { Suspense } from "react";

import { CupCentreView } from "@/components/cup/cup-centre-view";
import { loadCupCentre } from "@/lib/league/load-cup-centre";

type PageProps = {
  searchParams: Promise<{ season?: string }>;
};

export default function CupCentrePage({ searchParams }: PageProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Cup Centre
        </h1>
        <p className="text-base text-pitch-800">
          Who remains, who plays whom, and the route to the Final — bracket
          first. Read-only.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading cup…</p>}
      >
        <CupCentreContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CupCentreContent({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const result = await loadCupCentre(params.season ?? null);

  if (result.status === "unconfigured") {
    return (
      <p className="text-sm text-pitch-700">
        Supabase is not configured. Set{" "}
        <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
        to load Cup Centre.
      </p>
    );
  }

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load Cup Centre: {result.message}
      </p>
    );
  }

  return <CupCentreView data={result.data} />;
}
