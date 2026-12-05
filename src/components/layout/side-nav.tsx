"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import {
  commissionerNavPaths,
  globalNav,
  leagueNav,
  platformNav,
  primaryNavPaths,
} from "@/config/navigation";
import {
  canAccessCommissionerConsole,
  canAccessPlatformAdministration,
} from "@/lib/auth/roles";
import { DEFAULT_LEAGUE_SLUG, leaguePath } from "@/lib/league/paths";
import type { UserRole } from "@/types/database";

function SideLinkChrome({
  href,
  label,
  onNavigate,
  active,
}: {
  href: string;
  label: string;
  onNavigate?: () => void;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-pitch-800 text-white"
          : "text-pitch-100 hover:bg-pitch-800/50 hover:text-white"
      }`}
    >
      {label}
    </Link>
  );
}

function SideLinkActive({
  href,
  label,
  onNavigate,
}: {
  href: string;
  label: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <SideLinkChrome
      href={href}
      label={label}
      onNavigate={onNavigate}
      active={active}
    />
  );
}

function SideLink({
  href,
  label,
  onNavigate,
}: {
  href: string;
  label: string;
  onNavigate?: () => void;
}) {
  return (
    <Suspense
      fallback={
        <SideLinkChrome
          href={href}
          label={label}
          onNavigate={onNavigate}
          active={false}
        />
      }
    >
      <SideLinkActive href={href} label={label} onNavigate={onNavigate} />
    </Suspense>
  );
}

type SideNavProps = {
  onNavigate?: () => void;
  role?: UserRole | null;
  leagueSlug?: string | null;
  leagueName?: string | null;
};

export function SideNav({
  onNavigate,
  role = null,
  leagueSlug = null,
  leagueName = null,
}: SideNavProps) {
  const showCommissioner = canAccessCommissionerConsole(role);
  const showPlatform = canAccessPlatformAdministration(role);
  const slug = leagueSlug ?? DEFAULT_LEAGUE_SLUG;
  const brand = leagueName ?? "Dream League";
  const primary = leagueNav(slug, primaryNavPaths);
  const commissioner = leagueNav(slug, commissionerNavPaths);

  return (
    <div className="flex h-full flex-col gap-6 px-3 py-4">
      <Link
        href={leaguePath(slug, "/dashboard")}
        onClick={onNavigate}
        className="px-3 font-display text-2xl tracking-wide text-white"
      >
        {brand}
      </Link>

      <nav aria-label="Primary" className="flex flex-col gap-0.5">
        {primary.map((item) => (
          <SideLink key={item.href} {...item} onNavigate={onNavigate} />
        ))}
      </nav>

      <nav aria-label="Account" className="flex flex-col gap-0.5">
        {globalNav.map((item) => (
          <SideLink key={item.href} {...item} onNavigate={onNavigate} />
        ))}
      </nav>

      {showCommissioner || showPlatform ? (
        <div className="mt-auto space-y-4 border-t border-pitch-700 pt-4">
          {showCommissioner ? (
            <nav
              aria-label="Commissioner Console"
              className="flex flex-col gap-0.5"
            >
              {commissioner.map((item) => (
                <SideLink key={item.href} {...item} onNavigate={onNavigate} />
              ))}
            </nav>
          ) : null}
          {showPlatform ? (
            <nav
              aria-label="Platform Administration"
              className={`flex flex-col gap-0.5 ${
                showCommissioner ? "border-t border-pitch-700 pt-4" : ""
              }`}
            >
              {platformNav.map((item) => (
                <SideLink key={item.href} {...item} onNavigate={onNavigate} />
              ))}
            </nav>
          ) : null}
        </div>
      ) : (
        <div className="mt-auto" />
      )}
    </div>
  );
}
