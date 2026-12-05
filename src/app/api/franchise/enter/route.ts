import { NextResponse } from "next/server";

import {
  ACTIVE_FRANCHISE_COOKIE,
  serializeActiveFranchise,
} from "@/lib/league/active-franchise";
import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { leaguePath } from "@/lib/league/paths";
import { getSessionUser } from "@/lib/supabase/auth";

async function enterFranchise(teamId: string, requestUrl: string) {
  const session = await getSessionUser();
  if (!session) {
    const login = new URL("/login", requestUrl);
    login.searchParams.set("next", "/select-franchise");
    return NextResponse.redirect(login);
  }

  const seats = await listLinkedFranchiseSeats();
  const seat = seats.find((s) => s.teamId === teamId);
  if (!seat) {
    return NextResponse.redirect(new URL("/select-franchise", requestUrl));
  }

  const href = leaguePath(seat.leagueSlug, "/dashboard");
  const response = NextResponse.redirect(new URL(href, requestUrl));
  response.cookies.set({
    name: ACTIVE_FRANCHISE_COOKIE,
    value: serializeActiveFranchise({
      leagueSlug: seat.leagueSlug,
      teamId: seat.teamId,
    }),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}

/** Browser navigation helper: `/api/franchise/enter?teamId=…` */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const teamId = url.searchParams.get("teamId")?.trim() ?? "";
  if (!teamId) {
    return NextResponse.redirect(new URL("/select-franchise", url.origin));
  }
  return enterFranchise(teamId, url.origin);
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { teamId?: string } = {};
  try {
    body = (await request.json()) as { teamId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const teamId = typeof body.teamId === "string" ? body.teamId.trim() : "";
  if (!teamId) {
    return NextResponse.json({ error: "teamId is required." }, { status: 400 });
  }

  const seats = await listLinkedFranchiseSeats();
  const seat = seats.find((s) => s.teamId === teamId);
  if (!seat) {
    return NextResponse.json(
      { error: "That franchise is not linked to your account." },
      { status: 403 },
    );
  }

  const href = leaguePath(seat.leagueSlug, "/dashboard");
  const response = NextResponse.json({
    ok: true,
    href,
    leagueSlug: seat.leagueSlug,
    teamId: seat.teamId,
  });

  response.cookies.set({
    name: ACTIVE_FRANCHISE_COOKIE,
    value: serializeActiveFranchise({
      leagueSlug: seat.leagueSlug,
      teamId: seat.teamId,
    }),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return response;
}
