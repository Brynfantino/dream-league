import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verify Goal API `X-Goal-Signature: t=…,v1=…` over the raw request body.
 * @see https://goal-api.com/blog/verify-webhook-signatures
 */
export function verifyGoalWebhookSignature(opts: {
  rawBody: string;
  signatureHeader: string | null;
  secret: string;
  maxSkewSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { rawBody, signatureHeader, secret } = opts;
  const maxSkew = opts.maxSkewSeconds ?? 300;

  if (!signatureHeader) {
    return { ok: false, reason: "missing_signature_header" };
  }

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((piece) => {
      const [k, ...rest] = piece.trim().split("=");
      return [k, rest.join("=")];
    }),
  ) as { t?: string; v1?: string };

  if (!parts.t || !parts.v1) {
    return { ok: false, reason: "malformed_signature_header" };
  }

  const expected = createHmac("sha256", secret)
    .update(`${parts.t}.${rawBody}`)
    .digest("hex");

  try {
    const a = Buffer.from(parts.v1, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, reason: "bad_signature" };
    }
  } catch {
    return { ok: false, reason: "bad_signature" };
  }

  const skew = Math.abs(Date.now() / 1000 - Number(parts.t));
  if (!Number.isFinite(skew) || skew > maxSkew) {
    return { ok: false, reason: "stale_timestamp" };
  }

  return { ok: true };
}

export function webhookSecretFromEnv(): string | null {
  return (
    process.env.GOAL_WEBHOOK_SECRET?.trim() ||
    process.env.GOAL_API_WEBHOOK_SECRET?.trim() ||
    null
  );
}

export function goalApiKeyFromEnv(): string | null {
  return (
    process.env.GOAL_API_KEY?.trim() ||
    process.env.Dream_League_Goals?.trim() ||
    null
  );
}
