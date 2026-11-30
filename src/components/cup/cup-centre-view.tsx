"use client";

import { useState } from "react";

import { CupBracket } from "@/components/cup/cup-bracket";
import { CupGenerateDrawButton } from "@/components/cup/cup-generate-draw-button";
import { CupTieDetail } from "@/components/cup/cup-tie-detail";
import type { CupCentrePageData } from "@/lib/league/cup-centre-shared";

export function CupCentreView({ data }: { data: CupCentrePageData }) {
  const [selectedTieId, setSelectedTieId] = useState<string | null>(null);

  const selectedTie = selectedTieId
    ? (data.ties_by_id[selectedTieId] ?? null)
    : null;

  return (
    <div className="space-y-6">
      {/* Status strip — live competition only */}
      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        aria-label="Competition status"
      >
        <StatusTile
          label="Current round"
          value={data.current_round_name ?? "—"}
        />
        <StatusTile
          label="Competition status"
          value={data.competition_status_label}
        />
        <StatusTile
          label="Teams remaining"
          value={
            data.teams_remaining == null ? "—" : String(data.teams_remaining)
          }
        />
      </section>

      <p className="text-sm text-pitch-700">
        Active season:{" "}
        <span className="font-medium text-pitch-900">{data.season.name}</span>
        . Past cups and holders live under Dream League History → Cup History.
      </p>

      {data.note ? (
        <p className="text-sm text-pitch-700">{data.note}</p>
      ) : null}

      <CupGenerateDrawButton commissioner={data.commissioner} />

      {/* Bracket — primary feature */}
      <section
        className="space-y-3 rounded-sm border border-pitch-300 bg-gradient-to-b from-pitch-50/80 to-white/60 p-4"
        aria-labelledby="cup-bracket-heading"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="cup-bracket-heading"
              className="font-display text-3xl tracking-wide text-pitch-950"
            >
              Tournament Bracket
            </h2>
            <p className="text-sm text-pitch-700">
              {data.competition_name}
              {data.entrant_count != null
                ? ` · ${data.entrant_count} entrants`
                : ""}
              . Select a tie for match details. Replays stay on the tie — not
              as separate rounds.
            </p>
          </div>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-4">
          <CupBracket
            rounds={data.rounds}
            byes={data.byes}
            selectedTieId={selectedTieId}
            onSelectTie={setSelectedTieId}
          />
          <div className="mt-4 lg:mt-0">
            {selectedTie ? (
              <CupTieDetail
                tie={selectedTie}
                onClose={() => setSelectedTieId(null)}
              />
            ) : (
              <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/40 px-3 py-6 text-center text-sm text-pitch-700">
                Select a tie to see teams, cup score, goals, replay status, and
                how the winner advanced.
              </div>
            )}
          </div>
        </div>
      </section>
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
