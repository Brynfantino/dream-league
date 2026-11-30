"use client";

import Link from "next/link";

import type { CupCentreSetup } from "@/lib/league/cup-centre-shared";

function formatDrawDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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
            Competition status
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-pitch-700">
            {localPreviewActive
              ? "Preview mode — living competition simulated in the browser."
              : (setup.hint ??
                "Cup Centre shows the official draw once Platform Administration has conducted it.")}
          </p>
          <p className="mt-1 text-xs text-pitch-600">
            Eligible franchises: {setup.entrant_count}
            {setup.planned_rounds.length > 0
              ? ` · ${setup.planned_rounds.join(" → ")}`
              : ""}
            {setup.planned_bye_count > 0
              ? ` · ${setup.planned_bye_count} bye${setup.planned_bye_count === 1 ? "" : "s"} planned`
              : ""}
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
        </div>
      </div>

      {!localPreviewActive && setup.awaiting_official_draw ? (
        <div className="mt-4 rounded-sm border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p className="font-medium">Awaiting Official Draw</p>
          <p className="mt-1">
            Platform Administrator action required. The bracket will appear here
            once the official draw is conducted.
          </p>
          <Link
            href="/platform-administration"
            className="mt-2 inline-block font-medium underline underline-offset-2"
          >
            Open Platform Administration
          </Link>
        </div>
      ) : null}

      {!localPreviewActive && setup.draw_conducted_at ? (
        <div className="mt-4 rounded-sm border border-pitch-200 bg-pitch-50/60 px-3 py-2 text-sm text-pitch-800">
          <p>
            <span className="font-medium text-pitch-950">Draw conducted:</span>{" "}
            {formatDrawDate(setup.draw_conducted_at)}
          </p>
          <p className="mt-0.5">
            <span className="font-medium text-pitch-950">Conducted by:</span>{" "}
            {setup.draw_conducted_by_label ?? "Platform Administrator"}
          </p>
        </div>
      ) : null}

      {!localPreviewActive ? (
        <div className="mt-4">
          {setup.weekends.length === 0 ? (
            <p className="rounded-sm border border-pitch-200 bg-pitch-50/60 px-3 py-2 text-sm text-pitch-700">
              No cup weekends configured yet. Platform Administration sets the
              global calendar.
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
    </section>
  );
}
