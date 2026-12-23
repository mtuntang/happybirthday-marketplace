// The only module that knows Stripe's shapes. It reads three environment variables:
//   STRIPE_SECRET_KEY      the API key (test mode locally)
//   STRIPE_WEBHOOK_SECRET  signs webhook events (`whsec_...`, from the Dashboard or `stripe listen`)
//   STRIPE_API_BASE        optional: send API calls to this URL, which is how tests use a local fake
import Stripe from "stripe";
import type { CheckoutRequest, PaymentGateway, SessionFacts } from "./gateway";
import { EDIT_WINDOW_DAYS } from "@hbm/spec";

export type StripeEnv = { secretKey?: string; webhookSecret?: string; apiBase?: string };

export function readStripeEnv(env: Record<string, string | undefined> = process.env): StripeEnv {
  const get = (name: string) => env[name]?.trim() || undefined;
  return { secretKey: get("STRIPE_SECRET_KEY"), webhookSecret: get("STRIPE_WEBHOOK_SECRET"), apiBase: get("STRIPE_API_BASE") };
}

export function createStripeClient(secretKey: string, apiBase?: string): Stripe {
  const base = apiBase ? new URL(apiBase) : null;
  return new Stripe(secretKey, {
    maxNetworkRetries: 1,
    timeout: 8_000, // per attempt
    ...(base ? { host: base.hostname, port: base.port || (base.protocol === "https:" ? "443" : "80"), protocol: base.protocol === "https:" ? "https" : "http" } : {}),
  });
}

/** Stripe asks for at least 30 minutes between the session's creation and its expiry. We ask for a minute more, because the clock starts when Stripe receives the request, after we computed the time. */
const SESSION_LIFETIME_S = 31 * 60;

/** Session ids are `cs_test_...` or `cs_live_...`. Anything else never reaches Stripe, so an id in a URL cannot rewrite the API path. */
export const isSessionId = (value: string): boolean => /^cs_[A-Za-z0-9_]{1,200}$/.test(value);

const SESSION_EXPANSION = ["payment_intent.latest_charge"];

/** Retries for a refund that meets Stripe's in-flight idempotency conflict (409). See `refundPayment`. */
const REFUND_RETRIES = 4;

export function stripeGateway(stripe: Stripe, now: () => number = Date.now): PaymentGateway {
  const retrieve = async (id: string): Promise<SessionFacts | null> => {
    if (!isSessionId(id)) return null;
    try {
      return factsOf(await stripe.checkout.sessions.retrieve(id, { expand: SESSION_EXPANSION }));
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing") return null;
      throw error;
    }
  };

  return {
    async createSession(request: CheckoutRequest) {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        // Without this, Stripe may show a buyer their own currency (pounds to a UK buyer) instead of the CAD or USD price our site showed.
        adaptive_pricing: { enabled: false },
        line_items: [
          {
            quantity: 1,
            price_data: { currency: request.currency, unit_amount: request.amountCents, product_data: { name: request.productName } },
          },
        ],
        customer_email: request.email,
        client_reference_id: request.orderId,
        metadata: { orderId: request.orderId, cardId: request.cardId },
        success_url: request.successUrl,
        cancel_url: request.cancelUrl,
        expires_at: Math.floor(now() / 1000) + SESSION_LIFETIME_S,
        custom_text: {
          submit: { message: `You can edit your card for ${EDIT_WINDOW_DAYS} days after you pay. Its link is permanent.` },
        },
      });
      if (!session.url) throw new Error(`Stripe returned session ${session.id} without a url`);
      return { id: session.id, url: session.url };
    },

    retrieveSession: retrieve,

    async expireSession(id) {
      try {
        await stripe.checkout.sessions.expire(id);
        return "expired";
      } catch (error) {
        // Stripe only expires an open session. A session that is already expired is what we wanted, and a complete one is not.
        if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
        const session = await retrieve(id);
        if (session?.status === "expired") return "expired";
        if (session?.status === "complete") return "complete";
        throw error;
      }
    },

    async refundPayment(paymentIntentId, idempotencyKey) {
      try {
        // While a request with this key is still running, Stripe answers 409 `idempotency_key_in_use` and says to wait and retry with
        // the same key. The SDK does that, with backoff, but the client's one retry (0.5 s) is shorter than a refund can take, so webhook
        // retries and the success page that overlap the first caller would fail. Four retries wait about 2.5 to 4 s in all (measured), then give up and Stripe's webhook retry takes over.
        await stripe.refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey, maxNetworkRetries: REFUND_RETRIES });
      } catch (error) {
        // The key only remembers a refund for a day. A later retry finds the payment already refunded, which is the goal.
        if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "charge_already_refunded") return;
        throw error;
      }
    },
  };
}

/** Stripe's session, with the payment intent and its latest charge expanded, as the plain facts `fulfill` reads. */
export function factsOf(session: Stripe.Checkout.Session): SessionFacts {
  const intent = typeof session.payment_intent === "object" && session.payment_intent ? session.payment_intent : null;
  const charge = intent && typeof intent.latest_charge === "object" && intent.latest_charge ? intent.latest_charge : null;
  return {
    id: session.id,
    status: session.status === "complete" ? "complete" : session.status === "expired" ? "expired" : "open",
    paid: session.payment_status === "paid",
    orderId: session.metadata?.orderId ?? null,
    paymentIntentId: intent?.id ?? (typeof session.payment_intent === "string" ? session.payment_intent : null),
    amountCents: session.amount_total,
    currency: session.currency,
    paidAt: new Date((charge?.created ?? session.created) * 1000),
    receiptUrl: charge?.receipt_url ?? null,
    fullyRefunded: charge?.refunded === true,
  };
}

export type ListedSession = SessionFacts & { /** The payment was disputed, whether or not the dispute was lost. */ disputed: boolean };

/** Every Checkout Session on the account since `since`, newest first. For `auditPayments`. */
export async function* listSessions(stripe: Stripe, since: Date): AsyncGenerator<ListedSession> {
  const query = { created: { gte: Math.floor(since.getTime() / 1000) }, limit: 100, expand: SESSION_EXPANSION.map((path) => `data.${path}`) };
  for await (const session of stripe.checkout.sessions.list(query)) {
    const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
    const charge = typeof intent?.latest_charge === "object" ? intent.latest_charge : null;
    yield { ...factsOf(session), disputed: charge?.disputed === true };
  }
}

let cached: { key: string; apiBase?: string; gateway: PaymentGateway } | undefined;

/** The gateway for this process's environment, or null when `STRIPE_SECRET_KEY` is not set. Built on first use, so `next build` needs no keys. */
export function paymentGateway(env: StripeEnv = readStripeEnv()): PaymentGateway | null {
  if (!env.secretKey) return null;
  if (cached?.key !== env.secretKey || cached.apiBase !== env.apiBase) {
    cached = { key: env.secretKey, apiBase: env.apiBase, gateway: stripeGateway(createStripeClient(env.secretKey, env.apiBase)) };
  }
  return cached.gateway;
}
