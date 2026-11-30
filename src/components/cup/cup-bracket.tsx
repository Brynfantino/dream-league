"use client";

import type {
  CupCentreRoundColumn,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

type FeederRef = {
  tie: CupCentreTieView;
  side: "home" | "away";
};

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

/** Map each destination side → the tie that feeds it (for TBA → “Winner of …”). */
function buildFeederIndex(
  rounds: CupCentreRoundColumn[],
  byes: CupCentreTieView[],
): Map<string, FeederRef> {
  const index = new Map<string, FeederRef>();
  const all = [...byes, ...rounds.flatMap((r) => r.ties)];
  for (const tie of all) {
    if (!tie.feeds_into_tie_id || !tie.feeds_into_side) continue;
    index.set(`${tie.feeds_into_tie_id}:${tie.feeds_into_side}`, {
      tie,
      side: tie.feeds_into_side,
    });
  }
  return index;
}

function awaitingLabel(
  feeder: FeederRef | undefined,
  side: "home" | "away",
): string {
  if (!feeder) {
    return side === "home" ? "Awaiting home" : "Awaiting away";
  }
  const src = feeder.tie;
  if (src.status === "bye") {
    return src.home?.name ? `${src.home.name} (bye)` : "Bye";
  }
  const label = shortRoundLabel(src.round_name);
  const slot = src.bracket_slot + 1;
  if (src.home && src.away) {
    return `Winner · ${label}${slot}`;
  }
  return `From ${label}${slot}`;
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

function TieCard({
  tie,
  selected,
  onSelect,
  feederIndex,
  isFinal,
}: {
  tie: CupCentreTieView;
  selected: boolean;
  onSelect: (id: string) => void;
  feederIndex: Map<string, FeederRef>;
  isFinal: boolean;
}) {
  const decided = Boolean(tie.winner_side) && tie.status === "complete";
  const homeWinner = tie.winner_side === "home";
  const awayWinner = tie.winner_side === "away";
  const hasReplay =
    tie.replays.length > 0 || tie.status === "replay_needed";
  const homeFeeder = feederIndex.get(`${tie.id}:home`);
  const awayFeeder = feederIndex.get(`${tie.id}:away`);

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
          {isFinal ? "Final" : `${shortRoundLabel(tie.round_name)}${tie.bracket_slot + 1}`}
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
          ) : tie.status === "scheduled" || tie.status === "in_progress" ? (
            <span className="text-[0.6rem] uppercase tracking-wide text-pitch-500">
              Live path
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
          placeholder={awaitingLabel(homeFeeder, "home")}
        />
        <SideRow
          side={tie.away}
          isWinner={awayWinner}
          isLoser={decided && !awayWinner}
          decided={decided}
          placeholder={awaitingLabel(awayFeeder, "away")}
        />
      </div>
    </button>
  );
}

function ByeCard({
  bye,
  selected,
  onSelect,
}: {
  bye: CupCentreTieView;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const name = bye.home?.name ?? "Bye recipient";
  return (
    <button
      type="button"
      onClick={() => onSelect(bye.id)}
      className={`w-full min-w-[12.5rem] rounded-sm border border-dashed text-left transition ${
        selected
          ? "border-pitch-700 bg-pitch-100 ring-2 ring-pitch-600/30"
          : "border-pitch-400 bg-[linear-gradient(135deg,rgba(243,247,241,0.95),rgba(226,236,221,0.7))] hover:border-pitch-600"
      }`}
      aria-pressed={selected}
    >
      <div className="flex items-center justify-between px-2.5 py-1">
        <span className="rounded-[2px] bg-pitch-800 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-[#f3e2c0]">
          Bye
        </span>
        <span className="text-[0.6rem] uppercase tracking-wide text-pitch-600">
          Auto-advance
        </span>
      </div>
      <p className="px-2.5 pb-2 font-display text-xl tracking-wide text-pitch-950">
        {name}
      </p>
      <p className="border-t border-pitch-200/70 px-2.5 py-1 text-[0.7rem] text-pitch-600">
        Straight into the next round — no weekend fixture.
      </p>
    </button>
  );
}

function ConnectorColumn({ pairs }: { pairs: number }) {
  // Visual “pipes” between round columns — one elbow per destination slot.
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
  byes,
  selectedTieId,
  onSelectTie,
}: {
  rounds: CupCentreRoundColumn[];
  byes: CupCentreTieView[];
  selectedTieId: string | null;
  onSelectTie: (id: string) => void;
}) {
  if (rounds.length === 0 && byes.length === 0) {
    return (
      <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/50 px-4 py-10 text-center text-sm text-pitch-700">
        No bracket fixtures to display yet.
      </div>
    );
  }

  const feederIndex = buildFeederIndex(rounds, byes);
  const maxTies = Math.max(...rounds.map((r) => r.ties.length), 1);
  const rowHeight = 5.75; // rem — keeps later rounds vertically aligned

  return (
    <div className="space-y-4">
      <p className="text-xs text-pitch-600">
        Read left → right. Dark rows are winners; struck-through rows are out.
        Empty slots name the feeder tie instead of “TBA”.
      </p>

      <div className="cup-bracket-scroll -mx-1 overflow-x-auto pb-3">
        <div className="flex min-w-min items-stretch gap-0 px-1 py-2">
          {byes.length > 0 ? (
            <>
              <section
                className="flex w-[13.25rem] shrink-0 flex-col gap-3"
                aria-label="Byes"
              >
                <header className="rounded-sm border border-dashed border-pitch-400 bg-pitch-100/80 px-2 py-2 text-center">
                  <h3 className="font-display text-lg tracking-wide text-pitch-900">
                    Byes
                  </h3>
                  <p className="text-[0.65rem] uppercase tracking-[0.14em] text-pitch-600">
                    Skip to next round
                  </p>
                </header>
                <div
                  className="flex flex-1 flex-col justify-around gap-3"
                  style={{ minHeight: `${maxTies * rowHeight}rem` }}
                >
                  {byes.map((bye) => (
                    <ByeCard
                      key={bye.id}
                      bye={bye}
                      selected={selectedTieId === bye.id}
                      onSelect={onSelectTie}
                    />
                  ))}
                </div>
              </section>
              <ConnectorColumn pairs={Math.max(byes.length, 1)} />
            </>
          ) : null}

          {rounds.map((round, roundIndex) => {
            const isFinal = round.round_key === "final";
            const next = rounds[roundIndex + 1];
            const connectorPairs = next ? next.ties.length : 0;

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
                        {round.ties.length}{" "}
                        {round.ties.length === 1 ? "tie" : "ties"}
                      </p>
                    )}
                  </header>

                  <div
                    className="flex flex-1 flex-col justify-around gap-3"
                    style={{ minHeight: `${maxTies * rowHeight}rem` }}
                  >
                    {round.ties.map((tie) => (
                      <div
                        key={tie.id}
                        className="cup-bracket-slot relative flex items-center"
                      >
                        <TieCard
                          tie={tie}
                          selected={selectedTieId === tie.id}
                          onSelect={onSelectTie}
                          feederIndex={feederIndex}
                          isFinal={isFinal}
                        />
                      </div>
                    ))}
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
