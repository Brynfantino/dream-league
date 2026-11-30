"use client";

import type {
  CupCentreRoundColumn,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

const COL_WIDTH = 13.5; // rem
const CONNECTOR_W = 1.35; // rem
const HEADER_H = 3.6; // rem
/** Tall enough that opening-round cards (incl. byes) stay visually distinct. */
const SLOT_H = 7.25; // rem — fixed unit so connectors stay symmetrical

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

function openingLabel(tie: CupCentreTieView): string {
  if (tie.bracket_label) return tie.bracket_label;
  return `${shortRoundLabel(tie.round_name || "1st Round")}${tie.bracket_slot + 1}`;
}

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
      className={`cup-tie-card w-full overflow-hidden rounded-sm border border-dashed text-left transition ${
        selected
          ? "border-pitch-800 ring-2 ring-pitch-600/35"
          : "border-pitch-400 hover:border-pitch-600"
      } bg-white/90`}
      aria-pressed={selected}
    >
      <div className="flex items-center justify-between gap-2 border-b border-pitch-200/80 bg-pitch-50/60 px-2.5 py-1">
        <span className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
          {openingLabel(bye)}
        </span>
        <span className="rounded-[2px] bg-pitch-800 px-1 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-[#f3e2c0]">
          Bye
        </span>
      </div>
      <div className="divide-y divide-pitch-100">
        <div className="flex items-center justify-between gap-2 bg-pitch-800 px-2.5 py-1.5 text-sm font-semibold tracking-wide text-[#f3e2c0]">
          <span className="min-w-0 truncate">{name}</span>
        </div>
        <div className="flex items-center justify-between gap-2 bg-pitch-50/80 px-2.5 py-1.5 text-sm text-pitch-500">
          <span className="min-w-0 truncate italic">
            Auto-advance → {nextRound}
          </span>
        </div>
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
      className={`cup-tie-card group relative w-full overflow-hidden rounded-sm border text-left transition ${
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
            : openingLabel(tie)}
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

/** SVG merge connectors aligned to fixed slot geometry. */
function BracketConnectors({
  rounds,
  maxSlots,
}: {
  rounds: CupCentreRoundColumn[];
  maxSlots: number;
}) {
  const totalW =
    rounds.length * COL_WIDTH + Math.max(0, rounds.length - 1) * CONNECTOR_W;
  const bodyH = maxSlots * SLOT_H;
  const totalH = HEADER_H + bodyH;

  const paths: string[] = [];
  for (let r = 0; r < rounds.length - 1; r++) {
    const leftCount = rounds[r]!.ties.length;
    const rightCount = rounds[r + 1]!.ties.length;
    if (leftCount === 0 || rightCount === 0) continue;
    const leftSpan = maxSlots / leftCount;
    const rightSpan = maxSlots / rightCount;
    const x0 = (r + 1) * COL_WIDTH + r * CONNECTOR_W;
    const x1 = x0 + CONNECTOR_W;
    const midX = (x0 + x1) / 2;

    for (let i = 0; i < rightCount; i++) {
      const leftA = i * 2;
      const leftB = i * 2 + 1;
      if (leftB >= leftCount) {
        // Single feeder — straight line into destination mid.
        const yL =
          HEADER_H + (leftA + 0.5) * leftSpan * SLOT_H;
        const yR = HEADER_H + (i + 0.5) * rightSpan * SLOT_H;
        paths.push(`M ${x0} ${yL} H ${x1} V ${yR}`);
        continue;
      }
      const yA = HEADER_H + (leftA + 0.5) * leftSpan * SLOT_H;
      const yB = HEADER_H + (leftB + 0.5) * leftSpan * SLOT_H;
      const yR = HEADER_H + (i + 0.5) * rightSpan * SLOT_H;
      paths.push(
        `M ${x0} ${yA} H ${midX} V ${yB} M ${midX} ${yA} V ${yB} M ${midX} ${yR} H ${x1}`,
      );
    }
  }

  return (
    <svg
      className="cup-bracket-connectors-svg pointer-events-none absolute inset-0"
      width={`${totalW}rem`}
      height={`${totalH}rem`}
      viewBox={`0 0 ${totalW * 16} ${totalH * 16}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      {paths.map((d, i) => (
        <path
          key={i}
          d={d.replace(/[\d.]+/g, (n) => String(Number(n) * 16))}
          fill="none"
          stroke="var(--pitch-600)"
          strokeWidth="2"
          opacity="0.45"
        />
      ))}
    </svg>
  );
}

export function CupBracket({
  rounds,
  selectedTieId,
  onSelectTie,
}: {
  rounds: CupCentreRoundColumn[];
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

  const maxSlots = Math.max(...rounds.map((r) => r.ties.length), 1);
  const totalW =
    rounds.length * COL_WIDTH + Math.max(0, rounds.length - 1) * CONNECTOR_W;
  const bodyH = maxSlots * SLOT_H;

  return (
    <div className="space-y-3">
      <p className="text-xs text-pitch-600">
        Left → right to the Final. Select a tie for how it was won.
      </p>

      <div className="cup-bracket-scroll -mx-1 overflow-x-auto pb-3">
        <div
          className="relative px-1 py-2"
          style={{
            width: `${totalW}rem`,
            minHeight: `${HEADER_H + bodyH}rem`,
          }}
        >
          <BracketConnectors rounds={rounds} maxSlots={maxSlots} />

          <div className="relative z-[1] flex">
            {rounds.map((round, roundIndex) => {
              const isFinal = round.round_key === "final";
              const span = maxSlots / Math.max(round.ties.length, 1);
              const byeCount = round.ties.filter((t) => t.status === "bye").length;
              const playCount = round.ties.length - byeCount;

              return (
                <div key={`${round.round_order}-${round.round_key}`} className="flex">
                  <section
                    className="flex flex-col"
                    style={{ width: `${COL_WIDTH}rem` }}
                    aria-label={round.round_name}
                  >
                    <header
                      className={`flex flex-col justify-center rounded-sm border px-2 text-center ${
                        isFinal
                          ? "border-[#8a6a32] bg-gradient-to-b from-[#2a1a10] to-[#1a100a]"
                          : "border-pitch-300 bg-pitch-900"
                      }`}
                      style={{ height: `${HEADER_H}rem` }}
                    >
                      <h3 className="font-display text-lg leading-tight tracking-wide text-[#f3e2c0]">
                        {round.round_name}
                      </h3>
                      {round.date_label ? (
                        <p
                          className={`text-[0.7rem] tabular-nums ${
                            isFinal ? "text-[#d4b483]" : "text-pitch-200"
                          }`}
                        >
                          {round.date_label}
                        </p>
                      ) : isFinal ? (
                        <p className="text-[0.65rem] uppercase tracking-[0.16em] text-[#d4b483]">
                          Route ends here
                        </p>
                      ) : (
                        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-300">
                          {playCount > 0
                            ? `${playCount} ${playCount === 1 ? "tie" : "ties"}`
                            : ""}
                          {byeCount > 0
                            ? `${playCount > 0 ? " · " : ""}${byeCount} ${
                                byeCount === 1 ? "bye" : "byes"
                              }`
                            : ""}
                        </p>
                      )}
                    </header>

                    <div style={{ height: `${bodyH}rem` }}>
                      {round.ties.map((tie) => (
                        <div
                          key={tie.id}
                          className={`flex items-center px-0.5 ${
                            roundIndex === 0 ? "py-2" : "py-1"
                          }`}
                          style={{ height: `${span * SLOT_H}rem` }}
                        >
                          {tie.status === "bye" ? (
                            <ByeFixtureCard
                              bye={tie}
                              selected={selectedTieId === tie.id}
                              onSelect={onSelectTie}
                            />
                          ) : (
                            <TieCard
                              tie={tie}
                              selected={selectedTieId === tie.id}
                              onSelect={onSelectTie}
                              isFinal={isFinal}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </section>

                  {roundIndex < rounds.length - 1 ? (
                    <div
                      style={{ width: `${CONNECTOR_W}rem` }}
                      aria-hidden
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
