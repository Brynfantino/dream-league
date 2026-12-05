import Link from "next/link";
import { Suspense } from "react";

import { historyNavPaths, leagueNav } from "@/config/navigation";

const HISTORY_BLURBS: Record<string, string> = {
  "Trophy Room":
    "League and Cup cabinet — current holders and previous winners.",
  "Cup History":
    "Archived Dream League Cup brackets, holders, and weekend scorelines (GF–GA).",
  "All-Time Table":
    "Career Goals For, Goals Against, and League Points by franchise.",
  "Season Archive":
    "Browse previous seasons and view each final league table.",
  "Records & Insights":
    "Who was best, and what's interesting — records alongside league-wide insights.",
  "Franchise History":
    "Look back at any franchise in a chosen season — squad, transfers, finish, and trophies.",
};

export default function DreamLeagueHistoryPage({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-pitch-700">Loading history sections…</p>
      }
    >
      <HistoryIndex params={params} />
    </Suspense>
  );
}

async function HistoryIndex({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const items = leagueNav(leagueSlug, historyNavPaths);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="block border border-pitch-300 bg-pitch-50/60 px-5 py-6 transition-colors hover:border-pitch-500 hover:bg-pitch-100/80"
        >
          <h2 className="font-display text-2xl tracking-wide text-pitch-950">
            {item.label}
          </h2>
          <p className="mt-2 text-sm text-pitch-700">
            {HISTORY_BLURBS[item.label] ?? "Explore Dream League history."}
          </p>
        </Link>
      ))}
    </div>
  );
}
