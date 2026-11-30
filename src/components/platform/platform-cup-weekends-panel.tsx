"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { savePlatformCupWeekendsAction } from "@/lib/league/generate-cup-draw";
import { formatCupDateRange } from "@/lib/league/cup-date-format";

export type PlatformWeekendRow = {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
};

function emptyWeekend(sort_order: number): PlatformWeekendRow {
  return {
    id: `new-${sort_order}`,
    label: `Cup Weekend ${sort_order + 1}`,
    starts_on: "",
    ends_on: "",
    sort_order,
  };
}

export function PlatformCupWeekendsPanel({
  seasonName,
  initialWeekends,
}: {
  seasonName: string;
  initialWeekends: PlatformWeekendRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [weekends, setWeekends] = useState<PlatformWeekendRow[]>(() =>
    initialWeekends.length > 0
      ? initialWeekends
      : [emptyWeekend(0), emptyWeekend(1), emptyWeekend(2), emptyWeekend(3)],
  );

  function updateWeekend(
    index: number,
    patch: Partial<Pick<PlatformWeekendRow, "label" | "starts_on" | "ends_on">>,
  ) {
    setWeekends((prev) =>
      prev.map((w, i) => (i === index ? { ...w, ...patch } : w)),
    );
  }

  function addWeekend() {
    setWeekends((prev) => [...prev, emptyWeekend(prev.length)]);
  }

  function removeWeekend(index: number) {
    setWeekends((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((w, i) => ({ ...w, sort_order: i })),
    );
  }

  function onSave() {
    setError(null);
    setWarnings([]);
    setSavedNote(null);
    startTransition(async () => {
      const result = await savePlatformCupWeekendsAction(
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
      setSavedNote(
        result.tie_count > 0
          ? `Saved. Automatic draw created (${result.tie_count} ties, ${result.bye_count} byes).`
          : "Saved platform cup weekends for the active season.",
      );
      router.refresh();
    });
  }

  return (
    <section
      className="rounded-sm border border-pitch-300 bg-white/70 px-4 py-4"
      aria-labelledby="platform-cup-weekends-heading"
    >
      <div className="mb-4">
        <h2
          id="platform-cup-weekends-heading"
          className="font-display text-2xl tracking-wide text-pitch-950"
        >
          Cup weekends
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-pitch-700">
          Global calendar for{" "}
          <span className="font-medium text-pitch-900">{seasonName}</span>.
          Cup Centre consumes these dates; the draw generates automatically from
          active franchises when you save.
        </p>
      </div>

      <div className="space-y-2">
        {weekends.map((w, i) => (
          <div
            key={w.id}
            className="grid gap-2 rounded-sm border border-pitch-200 bg-pitch-50/50 p-2 sm:grid-cols-[1fr_8rem_8rem_auto]"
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
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => removeWeekend(i)}
                disabled={weekends.length <= 1}
                className="rounded-sm border border-pitch-300 bg-white px-2 py-1 text-xs text-pitch-700 hover:bg-pitch-100 disabled:opacity-40"
              >
                Remove
              </button>
            </div>
            {w.starts_on && w.ends_on ? (
              <p className="sm:col-span-4 text-xs text-pitch-600">
                {formatCupDateRange(w.starts_on, w.ends_on)}
              </p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addWeekend}
          className="rounded-sm border border-pitch-300 bg-white px-3 py-1.5 text-sm text-pitch-800 hover:bg-pitch-100"
        >
          Add weekend
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={pending}
          className="rounded-sm border border-pitch-800 bg-pitch-900 px-3 py-1.5 text-sm font-medium text-[#f3e2c0] hover:bg-pitch-800 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save cup weekends"}
        </button>
      </div>

      {error ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {savedNote ? (
        <p className="mt-3 text-sm text-pitch-800" role="status">
          {savedNote}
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
