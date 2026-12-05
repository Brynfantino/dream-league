import { redirect } from "next/navigation";

import { leaguePath } from "@/lib/league/paths";

export default async function TrophyRoomRedirectPage({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  redirect(leaguePath(leagueSlug, "/dream-league-history/trophy-room"));
}
