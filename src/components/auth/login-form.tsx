"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { createClient } from "@/lib/supabase/client";

type Mode = "sign_in" | "sign_up" | "magic_link";

export function LoginForm({
  configured,
  supabaseUrl = "",
  supabaseAnonKey = "",
  initialError = null,
  initialMode = "sign_in",
}: {
  configured: boolean;
  /** Passed from the server — published apps cannot expose these as NEXT_PUBLIC_*. */
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  initialError?: string | null;
  initialMode?: Mode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [pending, startTransition] = useTransition();

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setMessage(null);
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!configured) {
      setError("Supabase is not configured for this deployment.");
      return;
    }

    const supabase = createClient({
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    });
    if (!supabase) {
      setError("Supabase is not configured for this deployment.");
      return;
    }

    startTransition(async () => {
      if (mode === "magic_link") {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/select-franchise`,
          },
        });
        if (otpError) {
          setError(otpError.message);
          return;
        }
        setMessage("Check your email for the magic link.");
        return;
      }

      if (mode === "sign_up") {
        const { error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim() || undefined,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/select-franchise`,
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        setMessage(
          "Account created. If email confirmation is enabled, check your inbox; otherwise you can sign in now.",
        );
        setMode("sign_in");
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      router.replace("/select-franchise");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div className="flex gap-2 border-b border-pitch-300 pb-2 text-sm">
        {(
          [
            ["sign_in", "Sign in"],
            ["sign_up", "Create account"],
            ["magic_link", "Magic link"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => switchMode(value)}
            className={`rounded-md px-3 py-1.5 ${
              mode === value
                ? "bg-pitch-900 font-medium text-white"
                : "text-pitch-800 hover:bg-pitch-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!configured ? (
        <p className="border-l-4 border-pitch-300 py-2 pl-3 text-sm text-pitch-700">
          Supabase is not connected. Add{" "}
          <span className="font-mono text-xs">SUPABASE_URL</span> and{" "}
          <span className="font-mono text-xs">SUPABASE_ANON_KEY</span> (or{" "}
          <span className="font-mono text-xs">NEXT_PUBLIC_*</span> locally), then
          republish.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "sign_up" ? (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-pitch-800">
              Display name
            </span>
            <input
              type="text"
              name="display_name"
              autoComplete="nickname"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="w-full rounded-md border border-pitch-300 bg-white px-3 py-2 text-pitch-950 outline-none focus:border-pitch-600"
              placeholder="How managers will see you"
            />
          </label>
        ) : null}

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-pitch-800">Email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-md border border-pitch-300 bg-white px-3 py-2 text-pitch-950 outline-none focus:border-pitch-600"
          />
        </label>

        {mode !== "magic_link" ? (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-pitch-800">Password</span>
            <input
              type="password"
              name="password"
              required
              minLength={6}
              autoComplete={
                mode === "sign_up" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-md border border-pitch-300 bg-white px-3 py-2 text-pitch-950 outline-none focus:border-pitch-600"
            />
          </label>
        ) : (
          <p className="text-sm text-pitch-700">
            We&apos;ll email you a one-time link. No password needed.
          </p>
        )}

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

        <button
          type="submit"
          disabled={pending || !configured}
          className="w-full rounded-md bg-pitch-900 px-3 py-2.5 font-medium text-white hover:bg-pitch-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending
            ? "Working…"
            : mode === "sign_in"
              ? "Sign in"
              : mode === "sign_up"
                ? "Create account"
                : "Send magic link"}
        </button>
      </form>

      <p className="text-sm text-pitch-600">
        <Link href="/" className="underline hover:text-pitch-900">
          Back to home
        </Link>
        {" — "}
        league tools unlock after you sign in and select a franchise.
      </p>
    </div>
  );
}
