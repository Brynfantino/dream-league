"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { historyNavPaths, leagueNav } from "@/config/navigation";
import { useLeagueSlug } from "@/lib/league/league-slug-context";

function HistorySubnavChrome({
  items,
  activeHref,
}: {
  items: { href: string; label: string }[];
  activeHref: string | null;
}) {
  return (
    <nav
      aria-label="Dream League History sections"
      className="flex flex-wrap gap-2 border-b border-pitch-300 pb-3"
    >
      {items.map((item) => {
        const active =
          activeHref != null &&
          (activeHref === item.href || activeHref.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? "bg-pitch-800 text-white"
                : "bg-pitch-100 text-pitch-900 hover:bg-pitch-200"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function HistorySubnavActive({
  items,
}: {
  items: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  return <HistorySubnavChrome items={items} activeHref={pathname} />;
}

export function HistorySubnav() {
  const slug = useLeagueSlug();
  const items = leagueNav(slug, historyNavPaths);

  return (
    <Suspense fallback={<HistorySubnavChrome items={items} activeHref={null} />}>
      <HistorySubnavActive items={items} />
    </Suspense>
  );
}
