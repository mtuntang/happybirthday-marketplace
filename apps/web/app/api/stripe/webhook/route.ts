import { db } from "../../../../lib/db";
import { logEvent } from "../../../../lib/log";
import { paymentGateway, readStripeEnv } from "../../../../lib/stripe";
import { processWebhook } from "../../../../lib/webhook";

/** Stripe calls this with signed events. See `lib/webhook.ts`. */
export async function POST(request: Request) {
  const env = readStripeEnv();
  const gateway = paymentGateway(env);
  if (!gateway || !env.webhookSecret) {
    logEvent({ evt: "stripe_webhook", outcome: "not_configured" });
    return Response.json({ error: "payments_unavailable" }, { status: 503 });
  }
  return processWebhook(request, { db, gateway, webhookSecret: env.webhookSecret });
}
