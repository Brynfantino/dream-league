"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CupBracket } from "@/components/cup/cup-bracket";
import { CupTieDetail } from "@/components/cup/cup-tie-detail";
import { TeamNameLink } from "@/components/league/team-name-link";
import type { CupCentrePageData } from "@/lib/league/cup-centre-shared";

export function CupCentreView({ data }: { data: CupCentrePageData }) {
  const router = useRouter();
  const [selectedTieId, setSelectedTieId] = useState<string | null>(null);

  const selectedTie = selectedTieId
    ? (data.ties_by_id[selectedTieId] ?? null)
    : null;

  const activeSeasonId = data.seasons.find((s) => s.is_active)?.id;

  function onSeasonChange(seasonId: string) {
    const url =
      seasonId === activeSeasonId
        ? "/cup-centre"
        : `/cup-centre?season=${encodeURIComponent(seasonId)}`;
    router.push(url);
  }

  return (
    <div className="space-y-6">
      {/* Current holder */}
      <section
        className="relative overflow-hidden rounded-sm border border-[#5c3d22]/70 bg-gradient-to-r from-[#2a1a10] via-[#3a2616] to-[#1a100a] px-5 py-5 text-[#f3e2c0] shadow-[inset_0_1px_0_rgba(255,220,160,0.12)]"
        aria-labelledby="cup-holder-heading"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,transparent_40%,rgba(255,236,180,0.08)_50%,transparent_60%)]"
          aria-hidden
        />
        <p className="relative text-[0.7rem] uppercase tracking-[0.25em] text-[#d4b483]">
          Dream League Cup
        </p>
        <h2
          id="cup-holder-heading"
          className="relative font-display text-3xl tracking-wide sm:text-4xl"
        >
          Current Holder
        </h2>
        {data.current_holder ? (
          <p className="relative mt-2 font-display text-2xl tracking-wide text-white sm:text-3xl">
            <TeamNameLink
              name={data.current_holder.team_name}
              teamId={data.current_holder.link_team_id}
              className="underline-offset-4 hover:underline"
            />
            {data.current_holder.season_label ? (
              <span className="ml-3 text-base font-sans tracking-normal text-[#d4b483]">
                ({data.current_holder.season_label})
              </span>
            ) : null}
          </p>
        ) : (
          <p className="relative mt-2 text-sm text-[#d4b483]">
            No cup winner recorded yet.
          </p>
        )}
      </section>

      {/* Status strip */}
      <section
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        aria-label="Competition status"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
        </div>

        <label className="flex flex-col gap-1 text-sm text-pitch-800">
          <span className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600">
            Season
          </span>
          <select
            className="rounded-sm border border-pitch-300 bg-white/90 px-2 py-1.5 text-pitch-950"
            value={data.season.id}
            onChange={(e) => onSeasonChange(e.target.value)}
          >
            {data.seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.is_active ? " (active)" : ""}
              </option>
            ))}
          </select>
        </label>
      </section>

      {data.note ? (
        <p className="text-sm text-pitch-700">{data.note}</p>
      ) : null}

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
              . Select a tie for match details.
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
