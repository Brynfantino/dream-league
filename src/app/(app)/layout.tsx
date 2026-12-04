import { Suspense } from "react";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import { GlobalSearchLoader } from "@/components/search/global-search-loader";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const search = (
    <Suspense fallback={<GlobalSearchFallback />}>
      <GlobalSearchLoader />
    </Suspense>
  );

  return (
    <Suspense
      fallback={
        <AppShell
          sessionUser={null}
          displayName={null}
          role={null}
          search={search}
        >
          {children}
        </AppShell>
      }
    >
      <AppLayoutWithSession search={search}>{children}</AppLayoutWithSession>
    </Suspense>
  );
}

async function AppLayoutWithSession({
  children,
  search,
}: {
  children: React.ReactNode;
  search: React.ReactNode;
}) {
  await connection();
  const sessionUser = await getSessionUser();
  const profile = sessionUser ? await getCurrentProfile() : null;

  return (
    <AppShell
      sessionUser={sessionUser}
      displayName={profile?.display_name ?? null}
      role={profile?.role ?? null}
      search={search}
    >
      {children}
    </AppShell>
  );
}
