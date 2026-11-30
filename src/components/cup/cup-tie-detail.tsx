import { TeamNameLink } from "@/components/league/team-name-link";
import type { CupCentreTieView } from "@/lib/league/cup-centre-shared";

function formatNet(net: number | null): string {
  if (net == null) return "—";
  return net > 0 ? `+${net}` : `${net}`;
}

function formatScoreline(side: NonNullable<CupCentreTieView["home"]>): string {
  if (side.goals_for != null && side.goals_against != null) {
    return `${side.goals_for}-${side.goals_against}`;
  }
  return "—";
}

function SideBlock({
  label,
  side,
  isWinner,
}: {
  label: string;
  side: CupCentreTieView["home"];
  isWinner: boolean;
}) {
  if (!side) {
    return (
      <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/40 px-3 py-2 text-sm text-pitch-600">
        {label}: TBA
      </div>
    );
  }

  return (
    <div
      className={`rounded-sm border px-3 py-2 ${
        isWinner
          ? "border-pitch-600 bg-pitch-100/80"
          : "border-pitch-200 bg-white/70"
      }`}
    >
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600">
        {label}
        {isWinner ? " · Winner" : ""}
      </p>
      <p className="font-display text-xl tracking-wide text-pitch-950">
        <TeamNameLink name={side.name} teamId={side.link_team_id} />
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-xs text-pitch-800">
        <div>
          <dt className="text-pitch-600">Scoreline</dt>
          <dd className="font-mono text-sm">{formatScoreline(side)}</dd>
        </div>
        <div>
          <dt className="text-pitch-600">Cup score</dt>
          <dd className="font-mono text-sm">{formatNet(side.net)}</dd>
        </div>
        <div>
          <dt className="text-pitch-600">GF / GA</dt>
          <dd className="font-mono text-sm">
            {side.goals_for == null && side.goals_against == null
              ? "—"
              : `${side.goals_for ?? "—"} / ${side.goals_against ?? "—"}`}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function ReplayBlock({ replay }: { replay: CupCentreTieView }) {
  return (
    <div className="rounded-sm border border-amber-300/80 bg-amber-50/50 px-3 py-2 text-sm">
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-amber-900">
        Replay
        {replay.weekend_label ? ` · ${replay.weekend_label}` : ""}
      </p>
      <p className="mt-1 text-pitch-800">
        {replay.home?.name ?? "TBA"}{" "}
        <span className="font-mono text-xs">
          {replay.home ? formatScoreline(replay.home) : "—"}
        </span>
        {" vs "}
        {replay.away?.name ?? "TBA"}{" "}
        <span className="font-mono text-xs">
          {replay.away ? formatScoreline(replay.away) : "—"}
        </span>
      </p>
      <p className="mt-1 text-xs text-pitch-700">
        Cup score: {formatNet(replay.home?.net ?? null)} /{" "}
        {formatNet(replay.away?.net ?? null)}
        {replay.advancement_label ? ` · ${replay.advancement_label}` : ""}
      </p>
    </div>
  );
}

export function CupTieDetail({
  tie,
  onClose,
}: {
  tie: CupCentreTieView;
  onClose: () => void;
}) {
  const replayStatus =
    tie.replays.length > 0
      ? `Replay played (${tie.replays.length})`
      : tie.status === "replay_needed"
        ? "Replay required"
        : tie.status === "bye"
          ? "Bye"
          : tie.status === "complete"
            ? "Complete"
            : "Scheduled";

  return (
    <aside
      className="rounded-sm border border-pitch-300 bg-gradient-to-b from-white/90 to-pitch-50/80 p-4 shadow-sm"
      aria-labelledby="cup-tie-detail-heading"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.2em] text-pitch-600">
            Match
          </p>
          <h3
            id="cup-tie-detail-heading"
            className="font-display text-2xl tracking-wide text-pitch-950"
          >
            {tie.round_name}
          </h3>
          {tie.weekend_label ? (
            <p className="text-sm text-pitch-700">Weekend: {tie.weekend_label}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-pitch-700 underline-offset-2 hover:underline"
        >
          Close
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <SideBlock
          label="Team A"
          side={tie.home}
          isWinner={tie.winner_side === "home"}
        />
        <SideBlock
          label="Team B"
          side={tie.away}
          isWinner={tie.winner_side === "away"}
        />
      </div>

      {tie.replays.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600">
            Replays
          </p>
          {tie.replays.map((r) => (
            <ReplayBlock key={r.id} replay={r} />
          ))}
        </div>
      ) : null}

      <dl className="mt-4 space-y-2 border-t border-pitch-200 pt-3 text-sm text-pitch-800">
        <div className="flex justify-between gap-4">
          <dt className="text-pitch-600">Replay status</dt>
          <dd>{replayStatus}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-pitch-600">Advancement</dt>
          <dd>{tie.advancement_label ?? "—"}</dd>
        </div>
        {tie.played_on ? (
          <div className="flex justify-between gap-4">
            <dt className="text-pitch-600">Played</dt>
            <dd className="font-mono text-xs">{tie.played_on}</dd>
          </div>
        ) : null}
      </dl>
    </aside>
  );
}
