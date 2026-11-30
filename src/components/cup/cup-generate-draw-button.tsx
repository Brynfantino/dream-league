"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { generateCupDrawAction } from "@/lib/league/generate-cup-draw";
import type { CupCentreCommissioner } from "@/lib/league/cup-centre-shared";

export function CupGenerateDrawButton({
  commissioner,
}: {
  commissioner: CupCentreCommissioner;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  if (!commissioner.can_generate_draw) return null;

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
            {commissioner.hint ??
              "Configure cup weekends, then Generate Draw to build the knockout bracket."}
          </p>
          <p className="mt-1 text-xs text-pitch-600">
            Entrants: {commissioner.entrant_count}
            {commissioner.weekend_count > 0
              ? ` · Weekends: ${commissioner.weekend_count}`
              : " · Weekends will be created with the draw"}
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={pending}
          className="rounded-sm border border-pitch-800 bg-pitch-900 px-4 py-2 text-sm font-medium text-[#f3e2c0] transition hover:bg-pitch-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Generating…" : "Generate Draw"}
        </button>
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
