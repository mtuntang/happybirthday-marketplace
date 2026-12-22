import { createPendingOrder, getOwnedCard, listPendingSessionIds, markOrderExpired, type Db } from "@hbm/db";
import { priceFor } from "@hbm/spec";
import { fulfill } from "./fulfill";
import type { PaymentGateway } from "./gateway";
import { occasionName } from "./dashboard";
import { logEvent, type Logger } from "./log";

export type CheckoutResult =
  | { kind: "redirect"; url: string }
  /** The card is paid for already. `slug` is its permanent link. */
  | { kind: "already_live"; slug: string }
  /** Unknown card, or someone else's: the same answer, so ids cannot be probed. */
  | { kind: "not_found" }
  /** An earlier session was paid with a slow method that has not cleared. A second one could charge twice. */
  | { kind: "payment_in_progress" };

/** `country` is the buyer's, from the request headers (`countryFromHeaders`), or null when unknown. */
export type CheckoutInput = { userId: string; email: string; cardId: string; origin: string; country: string | null };

/**
 * Starts a payment for a draft card. Price comes from `priceFor` on the buyer's country, never from the
 * request body. The buyer's earlier unpaid sessions for this card are closed first, so one card is
 * rarely open to two payments. A pair that still gets through is refunded by `fulfill`.
 */
export async function startCheckout(deps: { db: Db; gateway: PaymentGateway; log?: Logger }, input: CheckoutInput): Promise<CheckoutResult> {
  const { db, gateway } = deps;
  const log = deps.log ?? logEvent;
  const card = await getOwnedCard(db, input.userId, input.cardId);
  if (!card) return { kind: "not_found" };
  if (card.editState.kind !== "draft") return { kind: "already_live", slug: card.slug };

  for (const sessionId of await listPendingSessionIds(db, { cardId: card.id, userId: input.userId })) {
    if ((await gateway.expireSession(sessionId)) === "expired") {
      await markOrderExpired(db, sessionId);
      continue;
    }
    // Paid after all (or being paid). Let the one payment path settle it.
    const settled = await fulfill(deps, sessionId);
    if (settled.kind === "settled" && settled.orderStatus === "paid") return { kind: "already_live", slug: card.slug };
    return { kind: "payment_in_progress" };
  }

  const price = priceFor(input.country);
  const orderId = crypto.randomUUID();
  const session = await gateway.createSession({
    orderId,
    cardId: card.id,
    email: input.email,
    productName: `Pixel card for ${card.spec.recipient.name || occasionName(card.spec.occasion)}`,
    amountCents: price.amountCents,
    currency: price.currency,
    successUrl: `${input.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`, // Stripe fills in the braces
    cancelUrl: `${input.origin}/design?card=${encodeURIComponent(card.id)}`,
  });

  try {
    const order = await createPendingOrder(db, { id: orderId, cardId: card.id, userId: input.userId, stripeSessionId: session.id, amountCents: price.amountCents, currency: price.currency });
    if (order.ok) {
      log({ evt: "checkout", outcome: "created", orderId, sessionId: session.id });
      return { kind: "redirect", url: session.url };
    }
    await closeUnusedSession(gateway, session.id, log);
    return order.reason === "already_live" ? { kind: "already_live", slug: card.slug } : { kind: "not_found" };
  } catch (error) {
    await closeUnusedSession(gateway, session.id, log);
    throw error;
  }
}

/** The order was not recorded, so nobody may pay this session. Best effort: it also expires on its own. */
async function closeUnusedSession(gateway: PaymentGateway, sessionId: string, log: Logger) {
  try {
    await gateway.expireSession(sessionId);
    log({ evt: "checkout", outcome: "session_closed_without_order", sessionId });
  } catch {
    log({ evt: "checkout", outcome: "session_left_to_expire", sessionId });
  }
}
