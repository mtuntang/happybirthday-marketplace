import { findOrderByPaymentIntent, markOrderExpired, markOrderRefunded, type Db } from "@hbm/db";
import Stripe from "stripe";
import { WEBHOOK_BODY_LIMIT, readCappedText } from "./api";
import { fulfill, type FulfillOutcome } from "./fulfill";
import type { PaymentGateway } from "./gateway";
import { logEvent, type LogFields, type Logger } from "./log";

export type WebhookDeps = { db: Db; gateway: PaymentGateway; webhookSecret: string; log?: Logger };

const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status });

/**
 * The signed event from Stripe, handled. The raw body is what Stripe signed, so it is read as text
 * and checked before anything parses it. The answer is 2xx only once the database holds the result,
 * so Stripe retries every failure. Every handler is a conditional update, so a retried or replayed
 * event changes nothing the second time.
 */
export async function processWebhook(request: Request, deps: WebhookDeps): Promise<Response> {
  const log = deps.log ?? logEvent;
  const body = await readCappedText(request, WEBHOOK_BODY_LIMIT);
  if (!body.ok) {
    log({ evt: "stripe_webhook", outcome: "payload_too_large" });
    return reply(413, { error: "payload_too_large" });
  }

  let event: Stripe.Event;
  try {
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new Error("missing Stripe-Signature header");
    // The async form works under Node's crypto and under Web Crypto (Bun, edge runtimes). The sync one throws on the latter.
    event = await Stripe.webhooks.constructEventAsync(body.text, signature, deps.webhookSecret);
  } catch {
    log({ evt: "stripe_webhook", outcome: "bad_signature" });
    return reply(400, { error: "bad_signature" });
  }

  try {
    const { outcome, ...rest } = await handle(event, deps);
    log({ evt: "stripe_webhook", type: event.type, id: event.id, outcome, ...rest });
    return reply(outcome === "order_missing" ? 503 : 200, { received: true, outcome });
  } catch (error) {
    log({ evt: "stripe_webhook", type: event.type, id: event.id, outcome: "error", error: error instanceof Error ? error.name : "unknown" });
    return reply(500, { error: "handler_failed" });
  }
}

type Handled = { outcome: string } & LogFields;

const fulfilled = (o: FulfillOutcome): Handled => ({ outcome: o.kind === "ignored" ? `ignored_${o.reason}` : o.kind, ...("cardId" in o ? { cardId: o.cardId } : {}) });

async function handle(event: Stripe.Event, { db, gateway, log }: WebhookDeps): Promise<Handled> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      return { orderId: session.metadata?.orderId, ...fulfilled(await fulfill({ db, gateway, log }, session.id)) };
    }
    case "checkout.session.async_payment_failed": // a slow method (bank debit) fell through: the order can never be paid, so free the card for a new checkout
    case "checkout.session.expired": {
      const session = event.data.object;
      const { changed } = await markOrderExpired(db, session.id);
      return { orderId: session.metadata?.orderId, outcome: changed ? "expired" : "unchanged" };
    }
    case "charge.refunded": {
      const charge = event.data.object;
      const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      // A partial refund leaves the card live. Only a refund of everything takes it down.
      if (!charge.refunded) return { outcome: "partial_refund_ignored" };
      const order = intentId ? await findOrderByPaymentIntent(db, intentId) : null;
      if (!order) return { outcome: "unknown_payment_intent" };
      const { changed } = await markOrderRefunded(db, order.stripeSessionId);
      return { orderId: order.id, outcome: changed ? "refunded" : "unchanged" };
    }
    case "charge.dispute.closed": {
      // While a dispute is open the card stays up. Losing it returns the money to the buyer, so it ends like a full refund.
      const dispute = event.data.object;
      if (dispute.status !== "lost") return { outcome: "dispute_not_lost" };
      const intentId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
      const order = intentId ? await findOrderByPaymentIntent(db, intentId) : null;
      if (!order) return { outcome: "unknown_payment_intent" };
      const { changed } = await markOrderRefunded(db, order.stripeSessionId);
      return { orderId: order.id, outcome: changed ? "dispute_lost" : "unchanged" };
    }
    default:
      return { outcome: "ignored_event" };
  }
}
