"use client";

import Link from "next/link";

import { signOutAction } from "@/lib/supabase/actions";
import type { SessionUser } from "@/lib/supabase/auth";

type TopNavProps = {
  onMenuClick: () => void;
  search?: React.ReactNode;
  sessionUser?: SessionUser | null;
  displayName?: string | null;
  leagueName?: string | null;
  hasActiveFranchise?: boolean;
};

export function TopNav({
  onMenuClick,
  search,
  sessionUser = null,
  displayName = null,
  leagueName = null,
  hasActiveFranchise = false,
}: TopNavProps) {
  const label =
    displayName?.trim() ||
    sessionUser?.email?.split("@")[0] ||
    "Account";

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-pitch-200 bg-pitch-50/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-pitch-300 text-pitch-900 lg:hidden"
        aria-label="Open navigation"
      >
        <span className="sr-only">Open menu</span>
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
        </svg>
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="hidden min-w-0 shrink-0 sm:block sm:max-w-[9.5rem] md:max-w-[12rem]">
          <p className="truncate text-sm font-semibold text-pitch-950">
            {hasActiveFranchise && leagueName ? leagueName : "Dream League"}
          </p>
          <p className="hidden truncate text-xs text-pitch-600 md:block">
            {hasActiveFranchise
              ? "Your franchise league site"
              : "Platform home"}
          </p>
        </div>

        {search ? (
          <div className="min-w-0 flex-1">{search}</div>
        ) : (
          <div className="min-w-0 flex-1" />
        )}

        <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
          {sessionUser ? (
            <>
              <Link
                href="/select-franchise"
                className="hidden rounded-md px-2 py-1.5 text-pitch-700 hover:bg-pitch-100 sm:inline"
              >
                Switch franchise
              </Link>
              <Link
                href="/account-settings"
                className="hidden max-w-[10rem] truncate rounded-md px-3 py-1.5 text-pitch-800 hover:bg-pitch-100 sm:inline"
                title={sessionUser.email ?? label}
              >
                {label}
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="rounded-md border border-pitch-300 px-3 py-1.5 font-medium text-pitch-900 hover:bg-pitch-100"
                >
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-pitch-900 px-3 py-1.5 font-medium text-white hover:bg-pitch-800"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
