"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { conductOfficialCupDrawAction } from "@/lib/league/generate-cup-draw";
import { DEFAULT_LEAGUE_SLUG, leaguePath } from "@/lib/league/paths";

export type PlatformDrawPanelProps = {
  seasonName: string;
  entrantCount: number;
  plannedRounds: string[];
  plannedByeCount: number;
  weekendCount: number;
  drawConductedAt: string | null;
  drawConductedByLabel: string | null;
  canConduct: boolean;
  blockedReason: string | null;
};

function formatDrawDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function PlatformOfficialDrawPanel(props: PlatformDrawPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function onConduct() {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const result = await conductOfficialCupDrawAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuccess(
        `Official draw conducted — ${result.tie_count} ties, ${result.bye_count} byes. Bracket is now locked.`,
      );
      router.refresh();
    });
  }

  const conducted = Boolean(props.drawConductedAt);

  return (
    <section
      className="rounded-sm border border-pitch-300 bg-white/70 px-4 py-4"
      aria-labelledby="platform-official-draw-heading"
    >
      <div className="mb-4">
        <h2
          id="platform-official-draw-heading"
          className="font-display text-2xl tracking-wide text-pitch-950"
        >
          Official cup draw
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-pitch-700">
          The competition for{" "}
          <span className="font-medium text-pitch-900">{props.seasonName}</span>{" "}
          is created automatically with eligible franchises. Conducting the
          draw is a deliberate event that locks the bracket for the season.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <div className="rounded-sm border border-pitch-200 bg-pitch-50/50 px-3 py-2">
          <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
            Eligible entrants
          </dt>
          <dd className="mt-1 font-medium text-pitch-950">
            {props.entrantCount}
          </dd>
        </div>
        <div className="rounded-sm border border-pitch-200 bg-pitch-50/50 px-3 py-2">
          <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
            Planned rounds
          </dt>
          <dd className="mt-1 font-medium text-pitch-950">
            {props.plannedRounds.length > 0
              ? props.plannedRounds.join(" → ")
              : "—"}
          </dd>
        </div>
        <div className="rounded-sm border border-pitch-200 bg-pitch-50/50 px-3 py-2">
          <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
            Byes (planned)
          </dt>
          <dd className="mt-1 font-medium text-pitch-950">
            {props.plannedByeCount}
          </dd>
        </div>
        <div className="rounded-sm border border-pitch-200 bg-pitch-50/50 px-3 py-2">
          <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-pitch-600">
            Cup weekends
          </dt>
          <dd className="mt-1 font-medium text-pitch-950">
            {props.weekendCount}
          </dd>
        </div>
      </dl>

      {conducted ? (
        <div className="mt-4 rounded-sm border border-pitch-400 bg-pitch-50/80 px-3 py-3 text-sm text-pitch-900">
          <p className="font-medium">Draw conducted</p>
          <p className="mt-1 text-pitch-700">
            {formatDrawDate(props.drawConductedAt!)}
            {props.drawConductedByLabel
              ? ` · Conducted by ${props.drawConductedByLabel}`
              : " · Conducted by Platform Administrator"}
          </p>
          <Link
            href={leaguePath(DEFAULT_LEAGUE_SLUG, "/cup-centre")}
            className="mt-2 inline-block text-sm font-medium text-pitch-950 underline underline-offset-2"
          >
            Open Cup Centre
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Status: <strong className="font-medium">Awaiting Official Draw</strong>
            . No bracket exists until you conduct it.
          </p>
          {props.blockedReason ? (
            <p className="text-sm text-pitch-700">{props.blockedReason}</p>
          ) : null}
          <button
            type="button"
            onClick={onConduct}
            disabled={pending || !props.canConduct}
            className="rounded-sm border border-pitch-800 bg-pitch-900 px-4 py-2 text-sm font-medium text-[#f3e2c0] hover:bg-pitch-800 disabled:opacity-50"
          >
            {pending ? "Conducting draw…" : "Conduct Official Cup Draw"}
          </button>
        </div>
      )}

      {error ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mt-3 text-sm text-pitch-800" role="status">
          {success}
        </p>
      ) : null}
    </section>
  );
}
