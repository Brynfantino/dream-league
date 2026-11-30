/**
 * Cup History — archive home for past Dream League Cup seasons.
 * Live competition stays on Cup Centre (active season only).
 *
 * When implemented, reuse the Cup Centre bracket / tie-detail shapes and:
 * - Show current + previous cup holders (hero belongs here / Trophy Room)
 * - Surface spreadsheet scorelines as goals scored–conceded (X–X) via
 *   home_gf/home_ga (and away_*), with weekend net as the cup score
 * - Align teams and progression so each franchise’s route to the Final is obvious
 * - Nest replays on the primary tie (never as separate bracket rounds)
 */

export default function CupHistoryPage() {
  return (
    <div className="space-y-4">
      <header className="space-y-2">
        <h2 className="font-display text-3xl tracking-wide text-pitch-950">
          Cup History
        </h2>
        <p className="max-w-2xl text-base text-pitch-800">
          Archived Dream League Cup brackets, holders, and weekend scorelines.
          The live competition stays on Cup Centre.
        </p>
      </header>

      <div className="rounded-sm border border-dashed border-pitch-300 bg-pitch-50/50 px-5 py-8 text-sm text-pitch-700">
        <p className="font-medium text-pitch-900">Coming next</p>
        <ul className="mt-3 list-inside list-disc space-y-1">
          <li>Season picker for completed cups</li>
          <li>Current holder hero (shared with Trophy Room)</li>
          <li>
            Bracket with GF–GA scorelines (spreadsheet X–X), nested replays, and
            aligned routes to the Final
          </li>
        </ul>
      </div>
    </div>
  );
}
