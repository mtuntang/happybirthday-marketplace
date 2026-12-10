import { findOrderBySession, markOrderDuplicateRefunded, markOrderPaid, markOrderRefunded, type Db } from "@hbm/db";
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
  | { kind: "duplicate_refunded"; cardId: string };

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

const detail = (o: FulfillOutcome) =>
  o.kind === "settled" ? { changed: o.changed, orderStatus: o.orderStatus } : o.kind === "ignored" ? { reason: o.reason } : o.kind === "unpaid" ? { orderStatus: o.orderStatus, sessionStatus: o.sessionStatus } : {};

async function settle({ db, gateway }: FulfillDeps, sessionId: string): Promise<FulfillOutcome> {
  const session = await gateway.retrieveSession(sessionId);
  if (!session) return { kind: "ignored", reason: "unknown_session" };
  if (!session.orderId) return { kind: "ignored", reason: "not_ours" };
  const order = await findOrderBySession(db, sessionId);
  if (!order) return { kind: "order_missing" };
  if (order.id !== session.orderId) return { kind: "ignored", reason: "not_ours" };
  const { cardId } = order;

  if (!session.paid) return { kind: "unpaid", cardId, orderStatus: order.status, sessionStatus: session.status };

  const paid = await markOrderPaid(db, {
    stripeSessionId: sessionId,
    paidAt: session.paidAt,
    receiptUrl: session.receiptUrl,
    paymentIntentId: session.paymentIntentId,
  });

  if (paid.changed) {
    // A `charge.refunded` event can arrive before the completion that this call handles. The refund
    // has nothing to act on then, so apply it now.
    if (session.fullyRefunded) await markOrderRefunded(db, sessionId);
    return { kind: "settled", cardId, orderStatus: session.fullyRefunded ? "refunded" : "paid", changed: true };
  }

  if (paid.reason === "double_payment") {
    if (!session.paymentIntentId) throw new Error(`paid session ${sessionId} has no payment intent to refund`);
    await gateway.refundPayment(session.paymentIntentId, `duplicate-${sessionId}`);
    await markOrderDuplicateRefunded(db, { stripeSessionId: sessionId, paymentIntentId: session.paymentIntentId, receiptUrl: session.receiptUrl });
    return { kind: "duplicate_refunded", cardId };
  }

  const current = await findOrderBySession(db, sessionId); // another call may have moved it since the read above
  return { kind: "settled", cardId, orderStatus: current?.status ?? order.status, changed: false };
}
