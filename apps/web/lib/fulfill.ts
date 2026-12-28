import { findOrderBySession, markOrderPaid, markOrderRefunded, markUnusedPaymentRefunded, type Db } from "@hbm/db";
import type { OrderStatus } from "@hbm/spec";
import type { PaymentGateway } from "./gateway";
import { logEvent, type Logger } from "./log";

export type FulfillOutcome =
  /** Stripe has no such session, or it is not one of ours. Nothing to do, and nothing to retry. */
  | { kind: "ignored"; reason: "unknown_session" | "not_ours" }
  /** Ours, but its order is not in the database (yet). A webhook answers 5xx so Stripe tries again. */
  | { kind: "order_missing" }
  /** Not paid: still open, or complete with a slow payment method that has not cleared. */
  | { kind: "unpaid"; cardId: string; orderStatus: OrderStatus; sessionStatus: "open" | "complete" | "expired" }
  /** Paid. `changed` is true for the one call that made the order paid. */
  | { kind: "settled"; cardId: string; orderStatus: OrderStatus; changed: boolean }
  /** Paid for a card that another payment already made live. This payment was refunded. */
  | { kind: "duplicate_refunded"; cardId: string }
  /** Paid, but the order had expired (`late`) or the amount was not the order's (`amount`). This payment was refunded and the card is not live. */
  | { kind: "rejected_refunded"; cardId: string; reason: "late" | "amount" };

export type FulfillDeps = { db: Db; gateway: PaymentGateway; log?: Logger };

/**
 * Makes the order behind a Checkout Session match what Stripe says, and nothing else, so it is
 * safe to call with any session id, from the webhook, the success redirect, or both at once.
 * Every write is a conditional update: running it twice, or concurrently, ends in the same state.
 * A crash between the refund and the order update is repaired by the next run, because the refund
 * carries an idempotency key.
 */
export async function fulfill(deps: FulfillDeps, sessionId: string): Promise<FulfillOutcome> {
  const outcome = await settle(deps, sessionId);
  (deps.log ?? logEvent)({ evt: "fulfill", sessionId, outcome: outcome.kind, ...detail(outcome) });
  return outcome;
}

/**
 * `fulfill` for the page Stripe sends the buyer back to, which anyone can open with any id. An order is stored before the buyer
 * ever sees its session, so an id with no order is not a payment of ours, and Stripe is not asked about it.
 */
export const fulfillFromVisitor = async (deps: FulfillDeps, sessionId: string): Promise<FulfillOutcome> =>
  (await findOrderBySession(deps.db, sessionId)) ? fulfill(deps, sessionId) : { kind: "ignored", reason: "unknown_session" };

const detail = (o: FulfillOutcome) =>
  o.kind === "settled" ? { changed: o.changed, orderStatus: o.orderStatus } : o.kind === "ignored" || o.kind === "rejected_refunded" ? { reason: o.reason } : o.kind === "unpaid" ? { orderStatus: o.orderStatus, sessionStatus: o.sessionStatus } : {};

async function settle({ db, gateway }: FulfillDeps, sessionId: string): Promise<FulfillOutcome> {
  const session = await gateway.retrieveSession(sessionId);
  if (!session) return { kind: "ignored", reason: "unknown_session" };
  if (!session.orderId) return { kind: "ignored", reason: "not_ours" };
  const order = await findOrderBySession(db, sessionId);
  if (!order) return { kind: "order_missing" };
  if (order.id !== session.orderId) return { kind: "ignored", reason: "not_ours" };
  const { cardId } = order;

  if (!session.paid) return { kind: "unpaid", cardId, orderStatus: order.status, sessionStatus: session.status };

  /** The payment cannot buy the card, so it goes back. The key makes every run of this ask for the same one refund. */
  const giveBack = async (why: "duplicate" | "late" | "amount") => {
    if (!session.paymentIntentId) throw new Error(`paid session ${sessionId} has no payment intent to refund`);
    await gateway.refundPayment(session.paymentIntentId, `${why}-${sessionId}`);
    await markUnusedPaymentRefunded(db, { stripeSessionId: sessionId, paymentIntentId: session.paymentIntentId, receiptUrl: session.receiptUrl });
  };

  const rightAmount = session.amountCents === order.amountCents && session.currency === order.currency;
  if (!rightAmount && (order.status === "pending" || order.status === "expired")) {
    await giveBack("amount");
    return { kind: "rejected_refunded", cardId, reason: "amount" };
  }

  const paid = await markOrderPaid(db, {
    stripeSessionId: sessionId,
    paidAt: session.paidAt,
    receiptUrl: session.receiptUrl,
    paymentIntentId: session.paymentIntentId,
  });
  if (!paid.changed && paid.reason === "double_payment") {
    await giveBack("duplicate");
    return { kind: "duplicate_refunded", cardId };
  }

  const status = paid.changed ? "paid" : ((await findOrderBySession(db, sessionId))?.status ?? order.status); // another call may have moved it since the read above
  if (status === "expired") {
    await giveBack("late");
    return { kind: "rejected_refunded", cardId, reason: "late" };
  }

  // `charge.refunded` finds its order by the payment intent, which `markOrderPaid` has only just stored. A refund before
  // that moment was announced to nobody, so ask Stripe once more. One after it finds the order.
  const refunded = status === "paid" && (session.fullyRefunded || (paid.changed && (await gateway.retrieveSession(sessionId))?.fullyRefunded === true));
  if (refunded) await markOrderRefunded(db, sessionId);
  return { kind: "settled", cardId, orderStatus: refunded ? "refunded" : status, changed: paid.changed };
}
