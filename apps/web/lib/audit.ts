// Does the database agree with Stripe about who paid? Read-only. It finds what the laws in docs/architecture.md forbid,
// including what no test can: an event Stripe never delivered, or a hand edit.
import type { Db } from "@hbm/db";
import type { ListedSession } from "./stripe";

const HOUR_MS = 3_600_000;

export type Mismatch = {
  sessionId: string;
  orderId: string | null;
  problem:
    | "paid_without_order"
    | "paid_but_not_settled"
    | "live_but_unpaid"
    | "live_but_refunded"
    | "live_at_wrong_amount"
    | "taken_down_but_money_kept"
    | "live_but_unknown_to_stripe";
};

type OrderFacts = { status: string; amountCents: number; currency: string };

/** What is wrong with one session, or null. `settled` is false while the payment is so new that its webhook may still be on the way. */
export function problemOf(s: ListedSession, order: OrderFacts | undefined, settled: boolean): Mismatch["problem"] | null {
  if (!order) return s.paid && !s.fullyRefunded && settled ? "paid_without_order" : null;
  switch (order.status) {
    case "paid":
      if (!s.paid) return "live_but_unpaid";
      if (s.fullyRefunded) return settled ? "live_but_refunded" : null;
      return s.amountCents === order.amountCents && s.currency === order.currency ? null : "live_at_wrong_amount";
    case "refunded":
      return s.fullyRefunded || s.disputed ? null : "taken_down_but_money_kept"; // a lost dispute returns the money without a refund
    default:
      return s.paid && settled ? "paid_but_not_settled" : null;
  }
}

/** Compare every Checkout Session of this app since `since`, and every live order made since, with the other side. */
export async function auditPayments(db: Db, sessions: AsyncIterable<ListedSession>, since: Date, now: Date = new Date()): Promise<{ checked: number; mismatches: Mismatch[] }> {
  const orders = new Map((await db.order.findMany({ where: { createdAt: { gte: since } }, select: { id: true, stripeSessionId: true, status: true, amountCents: true, currency: true } })).map((o) => [o.stripeSessionId, o]));
  const mismatches: Mismatch[] = [];
  const seen = new Set<string>();
  for await (const s of sessions) {
    if (!s.orderId) continue; // another app on the same Stripe account
    seen.add(s.id);
    const problem = problemOf(s, orders.get(s.id), now.getTime() - s.paidAt.getTime() > HOUR_MS);
    if (problem) mismatches.push({ sessionId: s.id, orderId: orders.get(s.id)?.id ?? s.orderId, problem });
  }
  // A session is made just before its order, so an order from the first hour may belong to a session older than `since`.
  for (const o of await db.order.findMany({ where: { status: "paid", createdAt: { gte: new Date(since.getTime() + HOUR_MS), lte: new Date(now.getTime() - HOUR_MS) } }, select: { id: true, stripeSessionId: true } })) {
    if (!seen.has(o.stripeSessionId)) mismatches.push({ sessionId: o.stripeSessionId, orderId: o.id, problem: "live_but_unknown_to_stripe" });
  }
  return { checked: seen.size, mismatches };
}
