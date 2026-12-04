import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { AccountSettingsForm } from "@/components/auth/account-settings-form";
import { teamPageHref } from "@/lib/league/team-links";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export default function AccountSettingsPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Account Settings
        </h1>
        <p className="max-w-2xl text-base text-pitch-800">
          Your Dream League profile and linked franchises. Crest and transfer
          controls come later.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading account…</p>
        }
      >
        <AccountSettingsContent />
      </Suspense>
    </div>
  );
}

async function AccountSettingsContent() {
  await connection();

  const session = await getSessionUser();
  if (!session) {
    redirect("/login");
  }

  const profile = await getCurrentProfile();
  const supabase = await createClient();

  let linkedTeams: {
    id: string;
    display_name: string;
    team_id: string;
    team_name: string;
  }[] = [];

  if (supabase) {
    const { data } = await supabase
      .from("team_managers")
      .select("id, display_name, team_id, teams(name)")
      .eq("profile_id", session.id);

    linkedTeams = (data ?? []).map((row) => {
      const teams = row.teams as
        | { name: string }
        | { name: string }[]
        | null;
      const teamName = Array.isArray(teams)
        ? (teams[0]?.name ?? "Unknown team")
        : (teams?.name ?? "Unknown team");
      return {
        id: String(row.id),
        display_name: String(row.display_name),
        team_id: String(row.team_id),
        team_name: teamName,
      };
    });
  }

  return (
    <>
      {!supabase ? (
        <p className="border-l-4 border-pitch-300 py-2 pl-3 text-sm text-pitch-700">
          {SUPABASE_UNCONFIGURED_HINT}
        </p>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950">
          Profile
        </h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-pitch-600">Email</dt>
            <dd className="mt-0.5 font-medium text-pitch-950">
              {session.email ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-pitch-600">Role</dt>
            <dd className="mt-0.5 font-medium uppercase tracking-wide text-pitch-950">
              {profile?.role ?? "visitor"}
            </dd>
          </div>
        </dl>
        <AccountSettingsForm
          initialDisplayName={profile?.display_name ?? ""}
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950">
          Linked teams
        </h2>
        {linkedTeams.length === 0 ? (
          <p className="max-w-xl text-sm text-pitch-700">
            No team link yet. After you sign up, a commissioner links your
            profile to a franchise seat. Until then you can browse the league as
            a visitor.
          </p>
        ) : (
          <ul className="space-y-2">
            {linkedTeams.map((row) => (
              <li
                key={row.id}
                className="border-l-4 border-pitch-600 py-2 pl-3 text-sm text-pitch-900"
              >
                <Link
                  href={teamPageHref(row.team_id)}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {row.team_name}
                </Link>
                <span className="text-pitch-600"> · {row.display_name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-pitch-600">
        <Link href="/dashboard" className="underline hover:text-pitch-900">
          Back to dashboard
        </Link>
      </p>
    </>
  );
}
