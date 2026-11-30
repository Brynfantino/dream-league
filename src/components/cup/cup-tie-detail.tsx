import { TeamNameLink } from "@/components/league/team-name-link";
import type {
  CupCentreGoalContribution,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

function formatNet(net: number | null): string {
  if (net == null) return "—";
  return net > 0 ? `+${net}` : `${net}`;
}

function formatScoreline(side: NonNullable<CupCentreTieView["home"]>): string {
  if (side.goals_for != null && side.goals_against != null) {
    return `${side.goals_for}–${side.goals_against}`;
  }
  return "—";
}

function headlineScore(tie: CupCentreTieView): string | null {
  if (!tie.home || !tie.away) return null;
  if (tie.home.goals_for != null && tie.away.goals_for != null) {
    return `${tie.home.goals_for}–${tie.away.goals_for}`;
  }
  if (tie.home.net != null && tie.away.net != null) {
    return `${formatNet(tie.home.net)} / ${formatNet(tie.away.net)}`;
  }
  return null;
}

function SideBlock({
  label,
  side,
  isWinner,
  placeholder,
}: {
  label: string;
  side: CupCentreTieView["home"];
  isWinner: boolean;
  placeholder: string;
}) {
  if (!side) {
    return (
      <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/40 px-3 py-2 text-sm text-pitch-600">
        <p className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600">
          {label}
        </p>
        <p className="mt-1 italic text-pitch-700">{placeholder}</p>
      </div>
    );
  }

  return (
    <div
      className={`rounded-sm border px-3 py-2 ${
        isWinner
          ? "border-pitch-700 bg-pitch-800 text-[#f3e2c0]"
          : "border-pitch-200 bg-white/70 text-pitch-950"
      }`}
    >
      <p
        className={`text-[0.65rem] uppercase tracking-[0.18em] ${
          isWinner ? "text-[#d4b483]" : "text-pitch-600"
        }`}
      >
        {label}
        {isWinner ? " · Winner" : ""}
      </p>
      <p className="font-display text-xl tracking-wide">
        <TeamNameLink
          name={side.name}
          teamId={side.link_team_id}
          className={isWinner ? "text-[#f3e2c0]" : undefined}
        />
      </p>
      <dl
        className={`mt-2 grid grid-cols-3 gap-2 text-xs ${
          isWinner ? "text-[#e8d7b0]" : "text-pitch-800"
        }`}
      >
        <div>
          <dt className={isWinner ? "text-[#d4b483]" : "text-pitch-600"}>
            Scoreline
          </dt>
          <dd className="font-mono text-sm">{formatScoreline(side)}</dd>
        </div>
        <div>
          <dt className={isWinner ? "text-[#d4b483]" : "text-pitch-600"}>
            Cup score
          </dt>
          <dd className="font-mono text-sm">{formatNet(side.net)}</dd>
        </div>
        <div>
          <dt className={isWinner ? "text-[#d4b483]" : "text-pitch-600"}>
            GF / GA
          </dt>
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
        {replay.home?.name ?? replay.home_placeholder ?? "Winner TBC"}{" "}
        <span className="font-mono text-xs">
          {replay.home ? formatScoreline(replay.home) : "—"}
        </span>
        {" vs "}
        {replay.away?.name ?? replay.away_placeholder ?? "Winner TBC"}{" "}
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

/**
 * How the tie was won — designed for live goal_events.
 * Empty list shows a ready placeholder so the panel layout stays stable.
 */
function GoalsSection({
  goalscorers,
  hasScoreline,
}: {
  goalscorers: CupCentreGoalContribution[];
  hasScoreline: boolean;
}) {
  return (
    <section
      className="mt-4 border-t border-pitch-200 pt-3"
      aria-labelledby="cup-tie-goals-heading"
    >
      <h4
        id="cup-tie-goals-heading"
        className="text-[0.65rem] uppercase tracking-[0.18em] text-pitch-600"
      >
        Goals
      </h4>
      {goalscorers.length > 0 ? (
        <ul className="mt-2 space-y-1 text-sm text-pitch-900">
          {goalscorers.map((g, i) => (
            <li key={`${g.player_id ?? g.player_name}-${i}`} className="flex gap-2">
              <span
                aria-hidden
                className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-pitch-700"
              />
              <span>
                {g.player_name}
                {g.goals > 1 ? (
                  <span className="text-pitch-600"> ({g.goals})</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm italic text-pitch-600">
          {hasScoreline
            ? "Goalscorers will appear here once weekend goal events are linked to this tie."
            : "Goalscorers appear here after the weekend is scored."}
        </p>
      )}
    </section>
  );
}

export function CupTieDetail({
  tie,
  onClose,
}: {
  tie: CupCentreTieView;
  onClose: () => void;
}) {
  if (tie.status === "bye") {
    return (
      <aside
        className="rounded-sm border border-dashed border-pitch-400 bg-pitch-50/70 p-4"
        aria-labelledby="cup-tie-detail-heading"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.65rem] uppercase tracking-[0.2em] text-pitch-600">
              {tie.bracket_label ? `${tie.bracket_label} · Bye` : "Bye"}
            </p>
            <h3
              id="cup-tie-detail-heading"
              className="font-display text-2xl tracking-wide text-pitch-950"
            >
              {tie.home?.name ?? "Bye"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-pitch-700 underline-offset-2 hover:underline"
          >
            Close
          </button>
        </div>
        <p className="mt-3 text-sm text-pitch-700">
          Auto-advance — no weekend fixture.
          {tie.feeds_into_round_name
            ? ` Progresses into ${tie.feeds_into_round_name}.`
            : ""}
        </p>
        <dl className="mt-4 space-y-2 border-t border-pitch-200 pt-3 text-sm text-pitch-800">
          <div className="flex justify-between gap-4">
            <dt className="text-pitch-600">Advancement</dt>
            <dd>{tie.advancement_label ?? "Bye"}</dd>
          </div>
        </dl>
      </aside>
    );
  }

  const score = headlineScore(tie);
  const replayStatus =
    tie.replays.length > 0
      ? `Replay played (${tie.replays.length})`
      : tie.status === "replay_needed"
        ? "Replay required"
        : tie.status === "complete"
          ? "Complete"
          : "Scheduled";

  const hasScoreline = Boolean(
    (tie.home?.goals_for != null && tie.away?.goals_for != null) ||
      (tie.home?.net != null && tie.away?.net != null),
  );

  return (
    <aside
      className="rounded-sm border border-pitch-300 bg-gradient-to-b from-white/90 to-pitch-50/80 p-4 shadow-sm"
      aria-labelledby="cup-tie-detail-heading"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.65rem] uppercase tracking-[0.2em] text-pitch-600">
            How they won
          </p>
          <h3
            id="cup-tie-detail-heading"
            className="font-display text-2xl tracking-wide text-pitch-950"
          >
            {tie.round_name}
          </h3>
          {tie.home && tie.away && score ? (
            <p className="mt-1 text-sm text-pitch-800">
              <span className="font-medium">{tie.home.name}</span>{" "}
              <span className="font-mono">{score}</span>{" "}
              <span className="font-medium">{tie.away.name}</span>
            </p>
          ) : null}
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
          placeholder={tie.home_placeholder ?? "Winner TBC"}
        />
        <SideBlock
          label="Team B"
          side={tie.away}
          isWinner={tie.winner_side === "away"}
          placeholder={tie.away_placeholder ?? "Winner TBC"}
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

      <GoalsSection
        goalscorers={tie.goalscorers}
        hasScoreline={hasScoreline}
      />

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
