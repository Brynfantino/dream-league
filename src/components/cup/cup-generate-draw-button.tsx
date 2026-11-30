"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { CupCentreCommissioner } from "@/lib/league/cup-centre-shared";
import { generateCupDrawAction } from "@/lib/league/generate-cup-draw";

export function CupCommissionerPanel({
  commissioner,
  onLocalPreview,
  localPreviewActive,
  onClearLocalPreview,
}: {
  commissioner: CupCentreCommissioner;
  onLocalPreview: () => void;
  localPreviewActive: boolean;
  onClearLocalPreview: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  function onGenerate() {
    setError(null);
    setWarnings([]);
    startTransition(async () => {
      const result = await generateCupDrawAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setWarnings(result.warnings);
      onClearLocalPreview();
      router.refresh();
    });
  }

  return (
    <section
      className="rounded-sm border border-pitch-400 bg-pitch-50/70 px-4 py-4"
      aria-labelledby="cup-commissioner-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="cup-commissioner-heading"
            className="font-display text-2xl tracking-wide text-pitch-950"
          >
            Commissioner
          </h2>
          <p className="mt-1 max-w-xl text-sm text-pitch-700">
            {localPreviewActive
              ? "Showing a local in-browser draw with simulated scores and replays. Nothing is saved."
              : (commissioner.hint ??
                "Preview the bracket locally before auth, or persist Generate Draw when signed in as commissioner.")}
          </p>
          <p className="mt-1 text-xs text-pitch-600">
            Entrants: {commissioner.entrant_count}
            {commissioner.weekend_count > 0
              ? ` · Weekends: ${commissioner.weekend_count}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {localPreviewActive ? (
            <button
              type="button"
              onClick={onClearLocalPreview}
              className="rounded-sm border border-pitch-400 bg-white px-4 py-2 text-sm font-medium text-pitch-900 hover:bg-pitch-100"
            >
              Exit local preview
            </button>
          ) : (
            <button
              type="button"
              onClick={onLocalPreview}
              className="rounded-sm border border-pitch-700 bg-pitch-100 px-4 py-2 text-sm font-medium text-pitch-950 hover:bg-pitch-200"
            >
              Preview local draw
            </button>
          )}
          {commissioner.can_generate_draw && !localPreviewActive ? (
            <button
              type="button"
              onClick={onGenerate}
              disabled={pending}
              className="rounded-sm border border-pitch-800 bg-pitch-900 px-4 py-2 text-sm font-medium text-[#f3e2c0] transition hover:bg-pitch-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? "Generating…" : "Generate Draw"}
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {warnings.length > 0 ? (
        <ul className="mt-3 list-inside list-disc text-sm text-amber-900">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
