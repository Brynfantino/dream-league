"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { CupCentreSetup } from "@/lib/league/cup-centre-shared";
import { ensureCupDrawAction } from "@/lib/league/generate-cup-draw";

export function CupSetupPanel({
  setup,
  onLocalPreview,
  localPreviewActive,
  onClearLocalPreview,
}: {
  setup: CupCentreSetup;
  onLocalPreview: () => void;
  localPreviewActive: boolean;
  onClearLocalPreview: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  function onEnsureDraw() {
    setError(null);
    setWarnings([]);
    startTransition(async () => {
      const result = await ensureCupDrawAction();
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
      className="rounded-sm border border-pitch-300 bg-white/70 px-4 py-4"
      aria-labelledby="cup-setup-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="cup-setup-heading"
            className="font-display text-2xl tracking-wide text-pitch-950"
          >
            Cup weekends
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-pitch-700">
            {localPreviewActive
              ? "Preview mode — living competition simulated in the browser."
              : (setup.hint ??
                "Cup Centre uses the platform cup weekend calendar. The draw places active franchises into the bracket automatically.")}
          </p>
          <p className="mt-1 text-xs text-pitch-600">
            Franchises: {setup.entrant_count}
            {setup.weekends.length > 0
              ? ` · ${setup.weekends.length} platform weekends`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {localPreviewActive ? (
            <button
              type="button"
              onClick={onClearLocalPreview}
              className="rounded-sm border border-pitch-400 bg-white px-3 py-1.5 text-sm font-medium text-pitch-900 hover:bg-pitch-100"
            >
              Exit preview
            </button>
          ) : (
            <button
              type="button"
              onClick={onLocalPreview}
              className="rounded-sm border border-pitch-700 bg-pitch-100 px-3 py-1.5 text-sm font-medium text-pitch-950 hover:bg-pitch-200"
            >
              Preview competition
            </button>
          )}
          {!localPreviewActive && setup.auto_draw_pending ? (
            <button
              type="button"
              onClick={onEnsureDraw}
              disabled={pending}
              className="rounded-sm border border-pitch-800 bg-pitch-900 px-3 py-1.5 text-sm font-medium text-[#f3e2c0] hover:bg-pitch-800 disabled:opacity-60"
            >
              {pending ? "Drawing…" : "Run automatic draw"}
            </button>
          ) : null}
        </div>
      </div>

      {!localPreviewActive ? (
        <div className="mt-4">
          {setup.weekends.length === 0 ? (
            <p className="rounded-sm border border-pitch-200 bg-pitch-50/60 px-3 py-2 text-sm text-pitch-700">
              No cup weekends configured yet. Platform Administration sets the
              global calendar — Cup Centre will use those dates automatically.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {setup.weekends.map((w) => (
                <li
                  key={w.id}
                  className="rounded-sm border border-pitch-200 bg-pitch-50/50 px-3 py-2"
                >
                  <p className="text-sm font-medium text-pitch-950">{w.label}</p>
                  <p className="text-xs text-pitch-600">
                    {w.date_label || `${w.starts_on} – ${w.ends_on}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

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
