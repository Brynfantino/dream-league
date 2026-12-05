import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { SelectFranchiseForm } from "@/components/auth/select-franchise-form";
import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { leaguePath } from "@/lib/league/paths";
import { getSessionUser } from "@/lib/supabase/auth";

export default function SelectFranchisePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Select franchise
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Choose a franchise and enter its league site. You can switch later
          from My Franchises.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading franchises…</p>}
      >
        <SelectFranchiseContent />
      </Suspense>
    </div>
  );
}

async function SelectFranchiseContent() {
  await connection();

  const session = await getSessionUser();
  if (!session) {
    redirect("/login?next=/select-franchise");
  }

  const seats = await listLinkedFranchiseSeats();

  if (seats.length === 0) {
    return (
      <div className="max-w-xl space-y-3 text-sm text-pitch-700">
        <p>
          No franchise is linked to your account yet. A League Owner links
          managers to seats after signup.
        </p>
        <p>
          <Link
            href="/account-settings"
            className="underline hover:text-pitch-900"
          >
            Account settings
          </Link>
          {" · "}
          <Link
            href={leaguePath("dream-league", "/dashboard")}
            className="underline hover:text-pitch-900"
          >
            Browse Dream League
          </Link>
        </p>
      </div>
    );
  }

  // Always show the picker (even for a single seat) so entry is an explicit
  // choice — do not auto-bounce to an empty dashboard.
  return <SelectFranchiseForm seats={seats} />;
}
