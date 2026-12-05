"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { FranchiseSeat } from "@/lib/league/franchises";

export function SelectFranchiseForm({ seats }: { seats: FranchiseSeat[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function enterFranchise(teamId: string) {
    setError(null);
    setPendingId(teamId);
    startTransition(async () => {
      try {
        const res = await fetch("/api/franchise/enter", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ teamId }),
        });
        const data = (await res.json()) as { error?: string; href?: string };
        if (!res.ok) {
          setError(data.error ?? "Could not enter franchise.");
          setPendingId(null);
          return;
        }
        router.replace(data.href ?? "/select-franchise");
        router.refresh();
      } catch {
        setError("Could not enter franchise.");
        setPendingId(null);
      }
    });
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p className="text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      <ul className="divide-y divide-pitch-200 border border-pitch-200">
        {seats.map((seat) => {
          const busy = pending && pendingId === seat.teamId;
          return (
            <li
              key={seat.seatId}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-display text-xl tracking-wide text-pitch-950">
                  {seat.teamName}
                </p>
                <p className="text-sm text-pitch-700">
                  {seat.leagueName}
                  <span className="text-pitch-400"> · </span>
                  {seat.seasonName}
                  <span className="text-pitch-400"> · </span>
                  {seat.managerDisplayName}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => enterFranchise(seat.teamId)}
                className="shrink-0 rounded-md bg-pitch-900 px-4 py-2 text-sm font-medium text-white hover:bg-pitch-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Entering…" : "Enter league"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
