import { Suspense } from "react";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import { GlobalSearchLoader } from "@/components/search/global-search-loader";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";

/** Platform-level pages (account, franchise picker, platform admin). */
export default function PlatformAppLayout({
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
          league={null}
          activeFranchise={null}
          search={search}
        >
          {children}
        </AppShell>
      }
    >
      <PlatformLayoutWithSession search={search}>
        {children}
      </PlatformLayoutWithSession>
    </Suspense>
  );
}

async function PlatformLayoutWithSession({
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
      league={null}
      activeFranchise={null}
      search={search}
    >
      {children}
    </AppShell>
  );
}
