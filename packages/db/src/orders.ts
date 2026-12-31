import { editableUntilFor } from "@hbm/spec";
import { Prisma } from "@prisma/client";
import type { Db } from "./client";

export type CreatePendingOrderResult =
  | { ok: true; orderId: string }
  | { ok: false; reason: "already_live" | "not_owner" };

/**
 * `id` lets the caller name the order before it exists, so the Stripe session can carry it as
 * metadata. A card that is missing and a card that is someone else's both give `not_owner`.
 */
export async function createPendingOrder(
  db: Db,
  input: { id?: string; cardId: string; userId: string; stripeSessionId: string; amountCents: number; currency: string },
): Promise<CreatePendingOrderResult> {
  const card = await db.card.findUnique({ where: { id: input.cardId }, select: { ownerId: true } });
  if (card?.ownerId !== input.userId) return { ok: false, reason: "not_owner" };
  const live = await db.order.findFirst({ where: { cardId: input.cardId, status: "paid" }, select: { id: true } });
  if (live) return { ok: false, reason: "already_live" };
  try {
    const order = await db.order.create({ data: { ...input, status: "pending" }, select: { id: true } });
    return { ok: true, orderId: order.id };
  } catch (error) {
    // The card was deleted between the check above and this insert (`deleteDraftCard`): it is gone, like any card that is not the buyer's.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return { ok: false, reason: "not_owner" };
    throw error;
  }
}

export type Changed = { changed: boolean };

/**
 * `not_pending`: the order is unknown, or already paid, expired or refunded. `double_payment`: the
 * card already has another paid order, so this payment must be refunded.
 */
export type MarkPaidResult = { changed: true } | { changed: false; reason: "not_pending" | "double_payment" };

/**
 * One conditional UPDATE, so the webhook and the success redirect can both call it, in any order or
 * at the same time, and exactly one of them changes the row.
 */
export async function markOrderPaid(
  db: Db,
  input: { stripeSessionId: string; paidAt: Date; receiptUrl: string | null; paymentIntentId?: string | null },
): Promise<MarkPaidResult> {
  try {
    const { count } = await db.order.updateMany({
      where: { stripeSessionId: input.stripeSessionId, status: "pending" },
      data: {
        status: "paid",
        paidAt: input.paidAt,
        editableUntil: editableUntilFor(input.paidAt),
        receiptUrl: input.receiptUrl,
        paymentIntentId: input.paymentIntentId ?? null,
      },
    });
    return count === 1 ? { changed: true } : { changed: false, reason: "not_pending" };
  } catch (error) {
    if (!violatesOnePaidOrderPerCard(error)) throw error; // any other unique violation is a bug and must surface
    // Another order of this card was paid, so this payment can never become the card's paid order.
    // The violation says nothing about where this order is now: a sibling settle of the same
    // session may have refunded it already. Only a still-pending order needs the refund.
    const order = await db.order.findUnique({ where: { stripeSessionId: input.stripeSessionId }, select: { status: true } });
    return order?.status === "pending" ? { changed: false, reason: "double_payment" } : { changed: false, reason: "not_pending" };
  }
}

/** The partial unique index `Order_cardId_paid_key`. Prisma reports it as a violation on `cardId`. */
const violatesOnePaidOrderPerCard = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && Array.isArray(error.meta?.target) && error.meta.target.includes("cardId");

/** Only a paid order can be refunded. The row keeps `paidAt` and `editableUntil` as history. */
export async function markOrderRefunded(db: Db, stripeSessionId: string): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId, status: "paid" },
    data: { status: "refunded" },
  });
  return { changed: count === 1 };
}

/**
 * A payment that could not buy its card, refunded in full: the card was already live, the order had expired, or the
 * amount was wrong. The order never became paid, so it keeps no dates: it never opened an edit window.
 */
export async function markUnusedPaymentRefunded(
  db: Db,
  input: { stripeSessionId: string; paymentIntentId: string; receiptUrl: string | null },
): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId: input.stripeSessionId, status: { in: ["pending", "expired"] } },
    data: { status: "refunded", paymentIntentId: input.paymentIntentId, receiptUrl: input.receiptUrl },
  });
  return { changed: count === 1 };
}

/** Only a pending order can expire. */
export async function markOrderExpired(db: Db, stripeSessionId: string): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId, status: "pending" },
    data: { status: "expired" },
  });
  return { changed: count === 1 };
}

export type OrderRef = Pick<Prisma.OrderGetPayload<object>, "id" | "cardId" | "userId" | "stripeSessionId" | "status" | "amountCents" | "currency">;

const ref = { id: true, cardId: true, userId: true, stripeSessionId: true, status: true, amountCents: true, currency: true } as const;

export const findOrderBySession = (db: Db, stripeSessionId: string): Promise<OrderRef | null> =>
  db.order.findUnique({ where: { stripeSessionId }, select: ref });

/** The order a `charge.refunded` event is about. Only orders that took a payment carry a payment intent. */
export const findOrderByPaymentIntent = (db: Db, paymentIntentId: string): Promise<OrderRef | null> =>
  db.order.findUnique({ where: { paymentIntentId }, select: ref });

/** The Checkout Sessions of this buyer's unpaid orders for a card, oldest first. */
export async function listPendingSessionIds(db: Db, input: { cardId: string; userId: string }): Promise<string[]> {
  const orders = await db.order.findMany({
    where: { cardId: input.cardId, userId: input.userId, status: "pending" },
    orderBy: { createdAt: "asc" },
    select: { stripeSessionId: true },
  });
  return orders.map((o) => o.stripeSessionId);
}
