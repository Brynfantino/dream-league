"use client";

import { useState, useTransition } from "react";

import type { UserRole } from "@/types/database";

export type ManagerSeatRow = {
  id: string;
  displayName: string;
  teamId: string;
  teamName: string;
  profileId: string | null;
  profileDisplayName: string | null;
  profileRole: UserRole | null;
};

export type LinkableProfile = {
  id: string;
  displayName: string | null;
  role: UserRole;
};

type ApiResult =
  | { ok: true; message?: string; profileId?: string }
  | { ok: false; error: string };

async function postJson(url: string, body: unknown): Promise<ApiResult> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let payload: ApiResult;
  try {
    payload = (await response.json()) as ApiResult;
  } catch {
    return {
      ok: false,
      error: `Request failed (${response.status}).`,
    };
  }
  if (!response.ok && payload && typeof payload === "object" && "ok" in payload) {
    return payload;
  }
  if (!response.ok) {
    return { ok: false, error: `Request failed (${response.status}).` };
  }
  return payload;
}

export function ManageManagersPanel({
  seats: initialSeats,
  profiles,
}: {
  seats: ManagerSeatRow[];
  profiles: LinkableProfile[];
}) {
  const [seats, setSeats] = useState(initialSeats);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function applyLink(seatId: string, profileId: string) {
    const profile = profiles.find((row) => row.id === profileId);
    setSeats((current) =>
      current.map((seat) =>
        seat.id === seatId
          ? {
              ...seat,
              profileId,
              profileDisplayName: profile?.displayName ?? null,
              profileRole: profile?.role ?? null,
            }
          : seat,
      ),
    );
  }

  function applyUnlink(seatId: string) {
    setSeats((current) =>
      current.map((seat) =>
        seat.id === seatId
          ? {
              ...seat,
              profileId: null,
              profileDisplayName: null,
              profileRole: null,
            }
          : seat,
      ),
    );
  }

  function runLink(formData: FormData) {
    setMessage(null);
    setError(null);
    const seatId = String(formData.get("team_manager_id") ?? "");
    const profileId = String(formData.get("profile_id") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();

    startTransition(async () => {
      try {
        const result = await postJson("/api/commissioner/link-manager", {
          teamManagerId: seatId,
          profileId: profileId || undefined,
          email: email || undefined,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        const linkedProfileId = result.profileId ?? profileId;
        if (linkedProfileId) {
          applyLink(seatId, linkedProfileId);
        }
        setMessage(result.message ?? "Manager linked.");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong linking.",
        );
      }
    });
  }

  function runUnlink(formData: FormData) {
    setMessage(null);
    setError(null);
    const seatId = String(formData.get("team_manager_id") ?? "");

    startTransition(async () => {
      try {
        const result = await postJson("/api/commissioner/unlink-manager", {
          teamManagerId: seatId,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        applyUnlink(seatId);
        setMessage(result.message ?? "Manager unlinked.");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong unlinking.",
        );
      }
    });
  }

  const unlinked = seats.filter((seat) => !seat.profileId);
  const linked = seats.filter((seat) => seat.profileId);

  return (
    <div className="space-y-6">
      {error ? (
        <p className="text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-sm text-pitch-800" role="status">
          {message}
        </p>
      ) : null}

      <section className="space-y-3">
        <h3 className="font-display text-xl tracking-wide text-pitch-950">
          Unlinked seats
        </h3>
        {unlinked.length === 0 ? (
          <p className="text-sm text-pitch-700">Every manager seat is linked.</p>
        ) : (
          <ul className="space-y-4">
            {unlinked.map((seat) => (
              <li
                key={seat.id}
                className="border-l-4 border-amber-500 py-2 pl-3"
              >
                <p className="text-sm font-medium text-pitch-950">
                  {seat.teamName}
                  <span className="font-normal text-pitch-600">
                    {" "}
                    · {seat.displayName}
                  </span>
                </p>
                <form
                  className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
                  onSubmit={(event) => {
                    event.preventDefault();
                    runLink(new FormData(event.currentTarget));
                  }}
                >
                  <input type="hidden" name="team_manager_id" value={seat.id} />
                  <label className="block min-w-[12rem] flex-1 space-y-1">
                    <span className="text-xs font-medium text-pitch-700">
                      Profile
                    </span>
                    <select
                      name="profile_id"
                      defaultValue=""
                      className="w-full rounded-md border border-pitch-300 bg-white px-2 py-1.5 text-sm text-pitch-950"
                    >
                      <option value="">Select profile…</option>
                      {profiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {(profile.displayName || "Unnamed") +
                            ` (${profile.role})`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-[12rem] flex-1 space-y-1">
                    <span className="text-xs font-medium text-pitch-700">
                      Or signup email
                    </span>
                    <input
                      type="email"
                      name="email"
                      placeholder="person@example.com"
                      className="w-full rounded-md border border-pitch-300 bg-white px-2 py-1.5 text-sm text-pitch-950"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={pending}
                    className="rounded-md bg-pitch-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-pitch-800 disabled:opacity-60"
                  >
                    {pending ? "Linking…" : "Link"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-xl tracking-wide text-pitch-950">
          Linked seats
        </h3>
        {linked.length === 0 ? (
          <p className="text-sm text-pitch-700">No linked managers yet.</p>
        ) : (
          <ul className="space-y-3">
            {linked.map((seat) => (
              <li
                key={seat.id}
                className="flex flex-col gap-2 border-l-4 border-pitch-600 py-2 pl-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-pitch-900">
                  <p className="font-medium">
                    {seat.teamName}
                    <span className="font-normal text-pitch-600">
                      {" "}
                      · {seat.displayName}
                    </span>
                  </p>
                  <p className="text-pitch-700">
                    → {seat.profileDisplayName || "Named profile"}
                    {seat.profileRole ? ` · ${seat.profileRole}` : ""}
                  </p>
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    runUnlink(new FormData(event.currentTarget));
                  }}
                >
                  <input type="hidden" name="team_manager_id" value={seat.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    className="rounded-md border border-pitch-400 px-3 py-1.5 text-sm font-medium text-pitch-900 hover:border-pitch-700 disabled:opacity-60"
                  >
                    Unlink
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
