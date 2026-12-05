import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { LoginForm } from "@/components/auth/login-form";
import { getSessionUser } from "@/lib/supabase/auth";
import { getSupabaseEnv, hasPublicSupabaseEnv } from "@/lib/supabase/env";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-pitch-700 bg-pitch-900 px-4 py-4 text-pitch-50 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/l/dream-league/dashboard"
            className="font-display text-xl tracking-wide"
          >
            Dream League
          </Link>
          <Link
            href="/l/dream-league/dashboard"
            className="text-sm text-pitch-200 hover:text-white"
          >
            Back to league
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8 space-y-2">
          <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
            Sign in
          </h1>
          <p className="max-w-xl text-base text-pitch-800">
            Sign in to select your franchise and enter its league site. League
            pages stay public to browse. A League Owner links managers to
            franchises after signup.
          </p>
        </div>
        <Suspense
          fallback={
            <p className="text-sm text-pitch-700">Loading sign-in…</p>
          }
        >
          <LoginPageContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function LoginPageContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();

  const session = await getSessionUser();
  if (session) {
    redirect("/select-franchise");
  }

  const params = await searchParams;
  const initialError =
    typeof params.error === "string" && params.error.length > 0
      ? params.error
      : null;

  const env = getSupabaseEnv();

  return (
    <LoginForm
      configured={hasPublicSupabaseEnv()}
      supabaseUrl={env.url}
      supabaseAnonKey={env.anonKey}
      initialError={initialError}
    />
  );
}
