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
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const secret = webhookSecretFromEnv();
  const skipVerify =
    process.env.MATCHDAY_SKIP_WEBHOOK_VERIFY === "1" ||
    process.env.NODE_ENV === "development";

  if (!secret && !skipVerify) {
    return Response.json(
      { ok: false, error: "webhook_secret_unconfigured" },
      { status: 503 },
    );
  }

  if (secret) {
    const verified = verifyGoalWebhookSignature({
      rawBody,
      signatureHeader: request.headers.get("x-goal-signature"),
      secret,
    });
    if (!verified.ok) {
      return Response.json(
        { ok: false, error: verified.reason },
        { status: 401 },
      );
    }
  }

  let payload: GoalApiWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as GoalApiWebhookPayload;
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  // Acknowledge quickly; Goal API times out ~8s and retries on non-2xx.
  // Processing continues in this invocation after we have the body.
  try {
    const result = await ingestGoalApiWebhook(payload, {
      apiKey: goalApiKeyFromEnv(),
    });
    return Response.json({
      ok: true,
      handled: result.handled,
      inserted: result.inserted.length,
      ignoredReason: result.ignoredReason ?? null,
    });
  } catch (error) {
    console.error("matchday webhook ingest failed", error);
    return Response.json({ ok: false, error: "ingest_failed" }, { status: 500 });
  }
}
