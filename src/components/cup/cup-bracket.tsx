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
    return `${side.goals_for}–${side.goals_against}`;
  }
  return formatNet(side.net);
}

function shortRoundLabel(roundName: string): string {
  const n = roundName.toLowerCase();
  if (n.includes("qualif") || n.includes("1st")) return "Q";
  if (n.includes("16")) return "R16";
  if (n.includes("quarter") || n.includes("qtr")) return "QF";
  if (n.includes("semi")) return "SF";
  if (n.includes("final")) return "F";
  return "R";
}

function SideRow({
  side,
  isWinner,
  isLoser,
  decided,
  placeholder,
}: {
  side: CupCentreTieView["home"];
  isWinner: boolean;
  isLoser: boolean;
  decided: boolean;
  placeholder: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-sm ${
        isWinner
          ? "bg-pitch-800 text-[#f3e2c0]"
          : isLoser
            ? "bg-pitch-50/80 text-pitch-500"
            : "bg-white/90 text-pitch-950"
      }`}
    >
      <span
        className={`min-w-0 truncate ${
          isWinner
            ? "font-semibold tracking-wide"
            : isLoser
              ? "line-through decoration-pitch-300"
              : side
                ? "font-medium"
                : "italic text-pitch-500"
        }`}
      >
        {side ? side.name : placeholder}
      </span>
      <span
        className={`shrink-0 font-mono text-xs tabular-nums ${
          isWinner
            ? "text-[#f3e2c0]"
            : decided && isLoser
              ? "text-pitch-400"
              : "text-pitch-700"
        }`}
      >
        {side ? formatScoreline(side) : ""}
      </span>
    </div>
  );
}

/** Bye as a fixture in the opening column — same width as playable ties. */
function ByeFixtureCard({
  bye,
  selected,
  onSelect,
}: {
  bye: CupCentreTieView;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const name = bye.home?.name ?? "Bye recipient";
  const nextRound = bye.feeds_into_round_name ?? "Next round";

  return (
    <button
      type="button"
      onClick={() => onSelect(bye.id)}
      className={`cup-tie-card w-full min-w-[12.5rem] overflow-hidden rounded-sm border text-left transition ${
        selected
          ? "border-pitch-800 ring-2 ring-pitch-600/35"
          : "border-pitch-400 border-dashed hover:border-pitch-600"
      } bg-[linear-gradient(160deg,rgba(243,247,241,0.98),rgba(226,236,221,0.75))]`}
      aria-pressed={selected}
    >
      <div className="flex items-center justify-between gap-2 border-b border-pitch-200/80 px-2.5 py-1">
        <span className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
          {shortRoundLabel(bye.round_name || "1st Round")}
          {bye.bracket_slot >= 1000
            ? `B${bye.bracket_slot - 999}`
            : bye.bracket_slot + 1}
        </span>
        <span className="rounded-[2px] bg-pitch-800 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-[#f3e2c0]">
          Bye
        </span>
      </div>

      <div className="bg-pitch-800 px-2.5 py-1.5 text-sm font-semibold tracking-wide text-[#f3e2c0]">
        <span className="block truncate">{name}</span>
      </div>

      <div className="border-t border-pitch-200/70 px-2.5 py-1.5 text-center">
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-pitch-700">
          Bye
        </p>
        <p className="mt-0.5 text-pitch-500" aria-hidden>
          ↓
        </p>
        <p className="truncate text-xs font-medium text-pitch-800">
          {nextRound}
        </p>
      </div>
    </button>
  );
}

function TieCard({
  tie,
  selected,
  onSelect,
  isFinal,
}: {
  tie: CupCentreTieView;
  selected: boolean;
  onSelect: (id: string) => void;
  isFinal: boolean;
}) {
  const decided = Boolean(tie.winner_side) && tie.status === "complete";
  const homeWinner = tie.winner_side === "home";
  const awayWinner = tie.winner_side === "away";
  const hasReplay =
    tie.replays.length > 0 || tie.status === "replay_needed";

  return (
    <button
      type="button"
      onClick={() => onSelect(tie.id)}
      className={`cup-tie-card group relative w-full min-w-[12.5rem] overflow-hidden rounded-sm border text-left transition ${
        selected
          ? "border-pitch-800 ring-2 ring-pitch-600/35"
          : isFinal
            ? "border-[#8a6a32] shadow-[0_0_0_1px_rgba(138,106,50,0.25)]"
            : "border-pitch-300 hover:border-pitch-600"
      } ${decided ? "bg-pitch-50/40" : "bg-white/90"}`}
      aria-pressed={selected}
    >
      {isFinal ? (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#8a6a32] via-[#d4b483] to-[#8a6a32]"
          aria-hidden
        />
      ) : null}

      <div className="flex items-center justify-between gap-2 border-b border-pitch-200/80 bg-pitch-50/60 px-2.5 py-1">
        <span className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
          {isFinal
            ? "Final"
            : `${shortRoundLabel(tie.round_name)}${tie.bracket_slot + 1}`}
        </span>
        <span className="flex items-center gap-1.5">
          {hasReplay ? (
            <span className="rounded-[2px] bg-amber-100 px-1 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-amber-900">
              {tie.replays.length > 0 ? "Replay" : "Replay due"}
            </span>
          ) : null}
          {decided ? (
            <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-pitch-700">
              Won
            </span>
          ) : null}
        </span>
      </div>

      <div className="divide-y divide-pitch-100">
        <SideRow
          side={tie.home}
          isWinner={homeWinner}
          isLoser={decided && !homeWinner}
          decided={decided}
          placeholder={tie.home_placeholder ?? "Winner TBC"}
        />
        <SideRow
          side={tie.away}
          isWinner={awayWinner}
          isLoser={decided && !awayWinner}
          decided={decided}
          placeholder={tie.away_placeholder ?? "Winner TBC"}
        />
      </div>
    </button>
  );
}

function ConnectorColumn({ pairs }: { pairs: number }) {
  return (
    <div
      className="cup-bracket-connectors pointer-events-none flex w-5 shrink-0 flex-col justify-around self-stretch pt-12"
      aria-hidden
    >
      {Array.from({ length: pairs }, (_, i) => (
        <div key={i} className="cup-bracket-elbow relative flex-1">
          <span className="cup-bracket-elbow-line" />
        </div>
      ))}
    </div>
  );
}

export function CupBracket({
  rounds,
  selectedTieId,
  onSelectTie,
}: {
  rounds: CupCentreRoundColumn[];
  /** @deprecated Byes are merged into the opening round column. */
  byes?: CupCentreTieView[];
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
  const rowHeight = 5.75;

  return (
    <div className="space-y-4">
      <p className="text-xs text-pitch-600">
        Left → right to the Final. Bye fixtures sit in the opening column.
        Empty slots show where the team will come from (e.g. Winner QF1).
      </p>

      <div className="cup-bracket-scroll -mx-1 overflow-x-auto pb-3">
        <div className="flex min-w-min items-stretch gap-0 px-1 py-2">
          {rounds.map((round, roundIndex) => {
            const isFinal = round.round_key === "final";
            const next = rounds[roundIndex + 1];
            const connectorPairs = next ? next.ties.length : 0;
            const byeCount = round.ties.filter((t) => t.status === "bye").length;
            const playCount = round.ties.length - byeCount;

            return (
              <div
                key={`${round.round_order}-${round.round_key}`}
                className="flex shrink-0 items-stretch"
              >
                <section
                  className="flex w-[13.25rem] flex-col gap-3"
                  aria-label={round.round_name}
                >
                  <header
                    className={`rounded-sm border px-2 py-2 text-center ${
                      isFinal
                        ? "border-[#8a6a32] bg-gradient-to-b from-[#2a1a10] to-[#1a100a]"
                        : "border-pitch-300 bg-pitch-900"
                    }`}
                  >
                    <h3 className="font-display text-lg tracking-wide text-[#f3e2c0]">
                      {round.round_name}
                    </h3>
                    {isFinal ? (
                      <p className="text-[0.65rem] uppercase tracking-[0.16em] text-[#d4b483]">
                        Route ends here
                      </p>
                    ) : (
                      <p className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-300">
                        {playCount > 0
                          ? `${playCount} ${playCount === 1 ? "tie" : "ties"}`
                          : null}
                        {byeCount > 0
                          ? `${playCount > 0 ? " · " : ""}${byeCount} ${
                              byeCount === 1 ? "bye" : "byes"
                            }`
                          : null}
                      </p>
                    )}
                  </header>

                  <div
                    className="flex flex-1 flex-col justify-around gap-3"
                    style={{ minHeight: `${maxTies * rowHeight}rem` }}
                  >
                    {round.ties.map((tie) =>
                      tie.status === "bye" ? (
                        <ByeFixtureCard
                          key={tie.id}
                          bye={tie}
                          selected={selectedTieId === tie.id}
                          onSelect={onSelectTie}
                        />
                      ) : (
                        <TieCard
                          key={tie.id}
                          tie={tie}
                          selected={selectedTieId === tie.id}
                          onSelect={onSelectTie}
                          isFinal={isFinal}
                        />
                      ),
                    )}
                  </div>
                </section>

                {connectorPairs > 0 ? (
                  <ConnectorColumn pairs={connectorPairs} />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
