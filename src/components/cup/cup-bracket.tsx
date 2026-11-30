"use client";

import type {
  CupCentreRoundColumn,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

function formatNet(net: number | null): string {
  if (net == null) return "";
  return net > 0 ? `+${net}` : `${net}`;
}

function formatScoreline(side: CupCentreTieView["home"]): string {
  if (!side) return "";
  if (side.goals_for != null && side.goals_against != null) {
    return `${side.goals_for}-${side.goals_against}`;
  }
  return formatNet(side.net);
}

function TieCard({
  tie,
  selected,
  onSelect,
}: {
  tie: CupCentreTieView;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const homeWinner = tie.winner_side === "home";
  const awayWinner = tie.winner_side === "away";
  const hasReplay =
    tie.replays.length > 0 || tie.status === "replay_needed";

  return (
    <button
      type="button"
      onClick={() => onSelect(tie.id)}
      className={`w-full min-w-[11.5rem] rounded-sm border text-left transition ${
        selected
          ? "border-pitch-700 bg-pitch-100 ring-2 ring-pitch-600/30"
          : "border-pitch-300 bg-white/85 hover:border-pitch-600"
      }`}
      aria-pressed={selected}
    >
      <div className="flex items-center justify-between border-b border-pitch-200 px-2 py-1">
        <span className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-600">
          Slot {tie.bracket_slot + 1}
        </span>
        <span className="flex items-center gap-1.5">
          {hasReplay ? (
            <span className="text-[0.65rem] font-medium text-amber-800">
              {tie.replays.length > 0
                ? `Replay ×${tie.replays.length}`
                : "Replay"}
            </span>
          ) : null}
          {tie.status === "complete" ? (
            <span className="text-[0.65rem] text-pitch-700">Done</span>
          ) : null}
        </span>
      </div>

      <div
        className={`flex items-center justify-between gap-2 px-2 py-1.5 text-sm ${
          homeWinner ? "bg-pitch-100/90 font-medium" : ""
        }`}
      >
        <span className="truncate">
          {tie.home ? (
            tie.home.name
          ) : (
            <span className="text-pitch-500">TBA</span>
          )}
        </span>
        <span className="font-mono text-xs text-pitch-700">
          {formatScoreline(tie.home)}
        </span>
      </div>

      <div
        className={`flex items-center justify-between gap-2 border-t border-pitch-100 px-2 py-1.5 text-sm ${
          awayWinner ? "bg-pitch-100/90 font-medium" : ""
        }`}
      >
        <span className="truncate">
          {tie.away ? (
            tie.away.name
          ) : (
            <span className="text-pitch-500">TBA</span>
          )}
        </span>
        <span className="font-mono text-xs text-pitch-700">
          {formatScoreline(tie.away)}
        </span>
      </div>
    </button>
  );
}

export function CupBracket({
  rounds,
  byes,
  selectedTieId,
  onSelectTie,
}: {
  rounds: CupCentreRoundColumn[];
  byes: CupCentreTieView[];
  selectedTieId: string | null;
  onSelectTie: (id: string) => void;
}) {
  if (rounds.length === 0) {
    return (
      <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/50 px-4 py-10 text-center text-sm text-pitch-700">
        No bracket fixtures to display yet.
      </div>
    );
  }

  const maxTies = Math.max(...rounds.map((r) => r.ties.length), 1);

  return (
    <div className="space-y-3">
      {byes.length > 0 ? (
        <p className="text-xs text-pitch-700">
          Byes:{" "}
          {byes
            .map((b) => b.home?.name)
            .filter(Boolean)
            .join(", ")}
        </p>
      ) : null}

      <div className="cup-bracket-scroll -mx-1 overflow-x-auto pb-2">
        <div className="flex min-w-min gap-4 px-1 py-2">
          {rounds.map((round) => {
            // Stretch shorter later rounds so winners sit on the visual path
            // toward the final (slot alignment without separate replay columns).
            const stretch =
              maxTies > 1 && round.ties.length < maxTies
                ? Math.max(12, (maxTies / Math.max(round.ties.length, 1)) * 4)
                : 3;

            return (
              <section
                key={`${round.round_order}-${round.round_key}`}
                className="flex w-[13rem] shrink-0 flex-col gap-3"
                aria-label={round.round_name}
              >
                <header className="sticky top-0 z-[1] rounded-sm border border-pitch-300 bg-pitch-900 px-2 py-2 text-center">
                  <h3 className="font-display text-lg tracking-wide text-[#f3e2c0]">
                    {round.round_name}
                  </h3>
                </header>
                <div
                  className="flex flex-1 flex-col justify-around"
                  style={{ gap: `${stretch * 0.15}rem`, minHeight: `${maxTies * 4.5}rem` }}
                >
                  {round.ties.map((tie) => (
                    <TieCard
                      key={tie.id}
                      tie={tie}
                      selected={selectedTieId === tie.id}
                      onSelect={onSelectTie}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
