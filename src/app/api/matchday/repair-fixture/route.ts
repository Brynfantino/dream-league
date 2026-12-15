import { timingSafeEqual } from "node:crypto";

import { repairMatchdayFixture } from "@/lib/matchday/repair-fixture";
import {
  goalApiKeyFromEnv,
  webhookSecretFromEnv,
} from "@/lib/matchday/verify-signature";

function bearerMatches(secret: string, token: string): boolean {
  const a = Buffer.from(secret);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Manual / one-shot fixture reconcile (score.changed path).
 * Auth: `Authorization: Bearer <GOAL_WEBHOOK_SECRET>` — same secret as
 * Goal API webhooks, so ops can repair without a browser session.
 */
export async function POST(request: Request) {
  const secret = webhookSecretFromEnv();
  if (!secret) {
    return Response.json(
      { ok: false, error: "webhook_secret_unconfigured" },
      { status: 503 },
    );
  }

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";
  if (!token || !bearerMatches(secret, token)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    fixtureId?: string;
    home?: string;
    away?: string;
    leagueName?: string;
  };

  const fixtureId = String(body.fixtureId ?? "").trim();
  const home = String(body.home ?? "").trim();
  const away = String(body.away ?? "").trim();
  if (!fixtureId || !home || !away) {
    return Response.json(
      { ok: false, error: "fixtureId_home_away_required" },
      { status: 400 },
    );
  }

  const apiKey = goalApiKeyFromEnv();
  if (!apiKey) {
    return Response.json(
      { ok: false, error: "goal_api_key_unconfigured" },
      { status: 503 },
    );
  }

  try {
    const result = await repairMatchdayFixture({
      fixtureId,
      home,
      away,
      leagueName: body.leagueName ?? null,
      apiKey,
    });
    return Response.json({
      ok: true,
      handled: result.handled,
      inserted: result.inserted.length,
      removed: result.removed.length,
      ignoredReason: result.ignoredReason ?? null,
      storageMode: result.storageMode ?? null,
      events: result.inserted.map((event) => ({
        type: event.event_type,
        headline: event.headline,
        providerEventId: event.provider_event_id,
      })),
      overturned: result.removed.map((event) => ({
        type: event.event_type,
        headline: event.headline,
        providerEventId: event.provider_event_id,
      })),
    });
  } catch (error) {
    console.error("matchday fixture repair failed", error);
    return Response.json({ ok: false, error: "repair_failed" }, { status: 500 });
  }
}
