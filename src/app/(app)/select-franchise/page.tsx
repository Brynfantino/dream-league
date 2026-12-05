import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { SelectFranchiseForm } from "@/components/auth/select-franchise-form";
import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { getSessionUser } from "@/lib/supabase/auth";

export default function SelectFranchisePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Select franchise
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Choose which franchise to open. League table, matchday, and team tools
          belong to that community until you switch.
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
      <div className="max-w-xl space-y-4 text-sm text-pitch-700">
        <p>
          No franchise is linked to your account yet. Create one when self-serve
          opens, or ask a League Owner to link you to a seat.
        </p>
        <p className="flex flex-wrap gap-3">
          <Link
            href="/create-franchise"
            className="rounded-md bg-pitch-900 px-4 py-2 font-medium text-white hover:bg-pitch-800"
          >
            Create franchise
          </Link>
          <Link
            href="/account-settings"
            className="rounded-md border border-pitch-300 px-4 py-2 font-medium text-pitch-900 hover:bg-pitch-100"
          >
            Account settings
          </Link>
          <Link
            href="/"
            className="rounded-md border border-pitch-300 px-4 py-2 font-medium text-pitch-900 hover:bg-pitch-100"
          >
            Home
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SelectFranchiseForm seats={seats} />
      <p className="text-sm text-pitch-700">
        Need another community?{" "}
        <Link
          href="/create-franchise"
          className="font-medium underline hover:text-pitch-950"
        >
          Create franchise
        </Link>
      </p>
    </div>
  );
}
