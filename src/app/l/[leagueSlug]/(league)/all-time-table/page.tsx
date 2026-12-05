import { redirect } from "next/navigation";

import { leaguePath } from "@/lib/league/paths";

export default async function AllTimeTableRedirectPage({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  redirect(leaguePath(leagueSlug, "/dream-league-history/all-time-table"));
}
