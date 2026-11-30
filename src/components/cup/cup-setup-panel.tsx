"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { CupCentreSetup, CupCentreWeekend } from "@/lib/league/cup-centre-shared";
import {
  ensureCupDrawAction,
  saveCupWeekendsAction,
} from "@/lib/league/generate-cup-draw";

function emptyWeekend(sort_order: number): CupCentreWeekend {
  return {
    id: `new-${sort_order}`,
    label: `Cup Weekend ${sort_order + 1}`,
    starts_on: "",
    ends_on: "",
    sort_order,
    date_label: "",
  };
}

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
  const [weekends, setWeekends] = useState<CupCentreWeekend[]>(() =>
    setup.weekends.length > 0
      ? setup.weekends
      : [emptyWeekend(0), emptyWeekend(1), emptyWeekend(2), emptyWeekend(3)],
  );

  function updateWeekend(
    index: number,
    patch: Partial<Pick<CupCentreWeekend, "label" | "starts_on" | "ends_on">>,
  ) {
    setWeekends((prev) =>
      prev.map((w, i) => (i === index ? { ...w, ...patch } : w)),
    );
  }

  function addWeekend() {
    setWeekends((prev) => [...prev, emptyWeekend(prev.length)]);
  }

  function onSaveWeekends() {
    setError(null);
    setWarnings([]);
    startTransition(async () => {
      const result = await saveCupWeekendsAction(
        weekends.map((w, i) => ({
          label: w.label,
          starts_on: w.starts_on,
          ends_on: w.ends_on,
          sort_order: i,
        })),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setWarnings(result.warnings);
      onClearLocalPreview();
      router.refresh();
    });
  }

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
            Cup calendar
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-pitch-700">
            {localPreviewActive
              ? "Preview mode — living competition simulated in the browser."
              : (setup.hint ??
                "Set weekend dates. The draw places active franchises into the bracket automatically.")}
          </p>
          <p className="mt-1 text-xs text-pitch-600">
            Franchises: {setup.entrant_count}
            {setup.weekends.length > 0
              ? ` · ${setup.weekends.length} weekends saved`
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
        </div>
      </div>

      {!localPreviewActive ? (
        <div className="mt-4 space-y-2">
          {weekends.map((w, i) => (
            <div
              key={w.id}
              className="grid gap-2 rounded-sm border border-pitch-200 bg-pitch-50/50 p-2 sm:grid-cols-[1fr_8rem_8rem]"
            >
              <label className="text-xs text-pitch-700">
                Label
                <input
                  className="mt-0.5 w-full rounded-sm border border-pitch-300 bg-white px-2 py-1 text-sm text-pitch-950"
                  value={w.label}
                  onChange={(e) => updateWeekend(i, { label: e.target.value })}
                />
              </label>
              <label className="text-xs text-pitch-700">
                Starts
                <input
                  type="date"
                  className="mt-0.5 w-full rounded-sm border border-pitch-300 bg-white px-2 py-1 text-sm text-pitch-950"
                  value={w.starts_on}
                  onChange={(e) =>
                    updateWeekend(i, { starts_on: e.target.value })
                  }
                />
              </label>
              <label className="text-xs text-pitch-700">
                Ends
                <input
                  type="date"
                  className="mt-0.5 w-full rounded-sm border border-pitch-300 bg-white px-2 py-1 text-sm text-pitch-950"
                  value={w.ends_on}
                  onChange={(e) => updateWeekend(i, { ends_on: e.target.value })}
                />
              </label>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={addWeekend}
              className="rounded-sm border border-pitch-300 bg-white px-3 py-1.5 text-sm text-pitch-800 hover:bg-pitch-100"
            >
              Add weekend
            </button>
            <button
              type="button"
              onClick={onSaveWeekends}
              disabled={pending}
              className="rounded-sm border border-pitch-800 bg-pitch-900 px-3 py-1.5 text-sm font-medium text-[#f3e2c0] hover:bg-pitch-800 disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save weekends"}
            </button>
            {setup.auto_draw_pending ? (
              <button
                type="button"
                onClick={onEnsureDraw}
                disabled={pending}
                className="rounded-sm border border-pitch-600 bg-pitch-100 px-3 py-1.5 text-sm font-medium text-pitch-950 hover:bg-pitch-200 disabled:opacity-60"
              >
                Run automatic draw
              </button>
            ) : null}
          </div>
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
