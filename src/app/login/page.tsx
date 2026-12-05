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
  searchParams: Promise<{ error?: string; mode?: string }>;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-pitch-700 bg-pitch-900 px-4 py-4 text-pitch-50 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="font-display text-xl tracking-wide">
            Dream League
          </Link>
          <Link href="/" className="text-sm text-pitch-200 hover:text-white">
            Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8 space-y-2">
          <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
            Sign in
          </h1>
          <p className="max-w-xl text-base text-pitch-800">
            Sign in or create an account, then select your franchise. League
            tools open only after that choice.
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
  searchParams: Promise<{ error?: string; mode?: string }>;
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
  const initialMode =
    params.mode === "sign_up" || params.mode === "magic_link"
      ? params.mode
      : "sign_in";

  const env = getSupabaseEnv();

  return (
    <LoginForm
      configured={hasPublicSupabaseEnv()}
      supabaseUrl={env.url}
      supabaseAnonKey={env.anonKey}
      initialError={initialError}
      initialMode={initialMode}
    />
  );
}
