import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { getSessionUser } from "@/lib/supabase/auth";

export default function CreateFranchisePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Create franchise
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Start a new franchise when you join another league or expand into a
          second community.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading…</p>
        }
      >
        <CreateFranchiseContent />
      </Suspense>
    </div>
  );
}

async function CreateFranchiseContent() {
  await connection();

  const session = await getSessionUser();
  if (!session) {
    redirect("/login?next=/create-franchise");
  }

  return (
    <div className="max-w-xl space-y-4 text-sm text-pitch-800">
      <p>
        Self-serve franchise creation is not open yet. Today a League Owner
        creates the seat and links your account after you sign up.
      </p>
      <p>
        Once self-serve lands, this page will let you name a franchise and join
        or found a league without a manual link.
      </p>
      <p className="flex flex-wrap gap-3 pt-2">
        <Link
          href="/select-franchise"
          className="rounded-md bg-pitch-900 px-4 py-2 font-medium text-white hover:bg-pitch-800"
        >
          My Franchises
        </Link>
        <Link
          href="/"
          className="rounded-md border border-pitch-300 px-4 py-2 font-medium text-pitch-900 hover:bg-pitch-100"
        >
          Back to home
        </Link>
      </p>
    </div>
  );
}
