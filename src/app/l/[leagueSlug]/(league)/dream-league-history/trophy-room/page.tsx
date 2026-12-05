import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { TrophyRoomView } from "@/components/trophy/trophy-room-view";
import { loadTrophyRoom } from "@/lib/league/load-trophy-room";

type TrophyRoomPageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function TrophyRoomPage({ params }: TrophyRoomPageProps) {
  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950 sm:text-3xl">
          Trophy Room
        </h2>
        <p className="text-sm text-pitch-800">
          League and Cup trophy cabinet — current holders and previous winners.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading trophies…</p>}
      >
        <TrophyRoomContent params={params} />
      </Suspense>
    </div>
  );
}

async function TrophyRoomContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const result = await loadTrophyRoom(leagueSlug);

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
        Could not load Trophy Room: {result.message}
        {result.message.toLowerCase().includes("permission denied") ? (
          <>
            {" "}
            Apply{" "}
            <code className="font-mono text-xs">
              20261125231200_public_read_grants.sql
            </code>{" "}
            in the Supabase SQL Editor (includes{" "}
            <code className="font-mono text-xs">GRANT SELECT</code> on{" "}
            <code className="font-mono text-xs">honours</code>).
          </>
        ) : null}
      </p>
    );
  }

  return <TrophyRoomView cabinets={result.cabinets} />;
}
