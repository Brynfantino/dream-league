"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { CupBracket } from "@/components/cup/cup-bracket";
import { CupTieDetailModal } from "@/components/cup/cup-tie-detail-modal";
import { TeamNameLink } from "@/components/league/team-name-link";
import type { CupCentrePageData } from "@/lib/league/cup-centre-shared";
import type { CupHistorySeasonOption } from "@/lib/league/load-cup-history";

export function CupHistoryView({
  seasons,
  selectedId,
  winner,
  winnerLinkTeamId,
  data,
}: {
  seasons: CupHistorySeasonOption[];
  selectedId: string;
  winner: string | null;
  winnerLinkTeamId: string | null;
  data: CupCentrePageData;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [selectedTieId, setSelectedTieId] = useState<string | null>(null);

  const selectedTie = selectedTieId
    ? (data.ties_by_id[selectedTieId] ?? null)
    : null;

  function onSeasonChange(nextId: string) {
    setSelectedTieId(null);
    const params = new URLSearchParams();
    params.set("season", nextId);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-pitch-800">
          <span className="font-medium text-pitch-900">Season</span>
          <select
            className="min-w-[12rem] rounded-sm border border-pitch-400 bg-white px-3 py-2 text-pitch-950"
            value={selectedId}
            onChange={(e) => onSeasonChange(e.target.value)}
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.winner ? ` — ${s.winner}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {winner ? (
        <section
          className="rounded-sm border border-[#8a6a32] bg-gradient-to-b from-[#2a1a10] to-[#1a100a] px-4 py-4"
          aria-labelledby="cup-history-holder-heading"
        >
          <p className="text-[0.65rem] uppercase tracking-[0.2em] text-[#d4b483]">
            Cup winners · {data.season.name}
          </p>
          <h2
            id="cup-history-holder-heading"
            className="font-display text-3xl tracking-wide text-[#f3e2c0] sm:text-4xl"
          >
            <TeamNameLink
              name={winner}
              teamId={winnerLinkTeamId}
              className="text-[#f3e2c0] hover:underline"
            />
          </h2>
        </section>
      ) : null}

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        aria-label="Competition status"
      >
        <StatusTile
          label="Final round"
          value={data.current_round_name ?? "—"}
        />
        <StatusTile
          label="Competition status"
          value={data.competition_status_label}
        />
        <StatusTile
          label="Teams in draw"
          value={
            data.entrant_count == null ? "—" : String(data.entrant_count)
          }
        />
      </section>

      <p className="text-sm text-pitch-700">
        Archived season:{" "}
        <span className="font-medium text-pitch-900">{data.season.name}</span>
        . The live competition is on Cup Centre.
      </p>

      {data.note ? <p className="text-sm text-pitch-700">{data.note}</p> : null}

      <section
        className="space-y-3 rounded-sm border border-pitch-300 bg-gradient-to-b from-pitch-50/80 to-white/60 p-4"
        aria-labelledby="cup-history-bracket-heading"
      >
        <div>
          <h2
            id="cup-history-bracket-heading"
            className="font-display text-3xl tracking-wide text-pitch-950"
          >
            Tournament Bracket
          </h2>
          <p className="text-sm text-pitch-700">
            {data.competition_name}
            {data.entrant_count != null
              ? ` · ${data.entrant_count} entrants`
              : ""}
            . Weekend scores are net points (GF−GA). Open a tie for the
            scoreline and how they progressed.
          </p>
        </div>

        <CupBracket
          rounds={data.rounds}
          selectedTieId={selectedTieId}
          onSelectTie={setSelectedTieId}
        />
      </section>

      {selectedTie ? (
        <CupTieDetailModal
          tie={selectedTie}
          onClose={() => setSelectedTieId(null)}
        />
      ) : null}
    </div>
  );
}

function StatusTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-pitch-300 bg-white/80 px-3 py-3">
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600">
        {label}
      </p>
      <p className="font-display text-2xl tracking-wide text-pitch-950">
        {value}
      </p>
    </div>
  );
}
