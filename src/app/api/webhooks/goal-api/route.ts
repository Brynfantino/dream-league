import {
  ingestGoalApiWebhook,
  type GoalApiWebhookPayload,
} from "@/lib/matchday/ingest";
import {
  goalApiKeyFromEnv,
  verifyGoalWebhookSignature,
  webhookSecretFromEnv,
} from "@/lib/matchday/verify-signature";

/**
 * Goal API webhook receiver.
 * Configure dashboard URL to: https://<host>/api/webhooks/goal-api
 *
 * Always requires GOAL_WEBHOOK_SECRET and a valid X-Goal-Signature.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const secret = webhookSecretFromEnv();

  if (!secret) {
    return Response.json(
      { ok: false, error: "webhook_secret_unconfigured" },
      { status: 503 },
    );
  }

  const verified = verifyGoalWebhookSignature({
    rawBody,
    signatureHeader: request.headers.get("x-goal-signature"),
    secret,
  });
  if (!verified.ok) {
    return Response.json({ ok: false, error: verified.reason }, { status: 401 });
  }

  let payload: GoalApiWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as GoalApiWebhookPayload;
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  try {
    const result = await ingestGoalApiWebhook(payload, {
      apiKey: goalApiKeyFromEnv(),
    });
    if (result.ignoredReason === "matchday_storage_not_durable") {
      console.error(
        "matchday webhook refused: DATABASE_URL missing in production",
      );
      return Response.json(
        {
          ok: false,
          error: "matchday_storage_not_durable",
          storageMode: result.storageMode ?? "memory",
        },
        { status: 503 },
      );
    }
    return Response.json({
      ok: true,
      handled: result.handled,
      inserted: result.inserted.length,
      removed: result.removed.length,
      ignoredReason: result.ignoredReason ?? null,
      storageMode: result.storageMode ?? null,
    });
  } catch (error) {
    console.error("matchday webhook ingest failed", error);
    return Response.json({ ok: false, error: "ingest_failed" }, { status: 500 });
  }
}
