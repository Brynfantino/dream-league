"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { useLeagueSlug } from "@/lib/league/league-slug-context";
import { leaguePath } from "@/lib/league/paths";

const TAB_DEFS = [
  { path: "/dream-league-history/records", label: "Records", exact: true },
  {
    path: "/dream-league-history/records/insights",
    label: "Insights",
    exact: false,
  },
] as const;

function RecordsInsightsSubnavChrome({
  tabs,
  pathname,
}: {
  tabs: { href: string; label: string; exact: boolean }[];
  pathname: string | null;
}) {
  return (
    <nav
      aria-label="Records and Insights"
      className="flex flex-wrap gap-2 border-b border-pitch-200 pb-3"
    >
      {tabs.map((tab) => {
        const active =
          pathname != null &&
          (tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? "bg-pitch-800 text-white"
                : "bg-pitch-100 text-pitch-900 hover:bg-pitch-200"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

function RecordsInsightsSubnavActive({
  tabs,
}: {
  tabs: { href: string; label: string; exact: boolean }[];
}) {
  const pathname = usePathname();
  return <RecordsInsightsSubnavChrome tabs={tabs} pathname={pathname} />;
}

export function RecordsInsightsSubnav() {
  const slug = useLeagueSlug();
  const tabs = TAB_DEFS.map((tab) => ({
    href: leaguePath(slug, tab.path),
    label: tab.label,
    exact: tab.exact,
  }));

  return (
    <Suspense
      fallback={<RecordsInsightsSubnavChrome tabs={tabs} pathname={null} />}
    >
      <RecordsInsightsSubnavActive tabs={tabs} />
    </Suspense>
  );
}
