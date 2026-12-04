import { Suspense } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { GlobalSearchFallback } from "@/components/search/global-search";
import { GlobalSearchLoader } from "@/components/search/global-search-loader";
import { getCurrentProfile, getSessionUser } from "@/lib/supabase/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  const profile = sessionUser ? await getCurrentProfile() : null;

  return (
    <AppShell
      sessionUser={sessionUser}
      displayName={profile?.display_name ?? null}
      search={
        <Suspense fallback={<GlobalSearchFallback />}>
          <GlobalSearchLoader />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
