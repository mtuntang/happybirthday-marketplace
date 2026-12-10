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
  const order = await db.order.create({ data: { ...input, status: "pending" }, select: { id: true } });
  return { ok: true, orderId: order.id };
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
    // The partial unique index on (cardId) WHERE status = 'paid' fired. Confirm that is why before
    // calling it a double payment: any other unique violation is a bug and must surface.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && (await isDoublePayment(db, input.stripeSessionId))) {
      return { changed: false, reason: "double_payment" };
    }
    throw error;
  }
}

async function isDoublePayment(db: Db, stripeSessionId: string): Promise<boolean> {
  const order = await db.order.findUnique({ where: { stripeSessionId }, select: { status: true, cardId: true } });
  if (order?.status !== "pending") return false;
  return (await db.order.count({ where: { cardId: order.cardId, status: "paid" } })) > 0;
}

/** Only a paid order can be refunded. The row keeps `paidAt` and `editableUntil` as history. */
export async function markOrderRefunded(db: Db, stripeSessionId: string): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId, status: "paid" },
    data: { status: "refunded" },
  });
  return { changed: count === 1 };
}

/**
 * A payment for a card that was already live, refunded in full. The order never became paid, so it
 * goes from `pending` straight to `refunded` and keeps no dates: it never opened an edit window.
 */
export async function markOrderDuplicateRefunded(
  db: Db,
  input: { stripeSessionId: string; paymentIntentId: string; receiptUrl: string | null },
): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId: input.stripeSessionId, status: "pending" },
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

export type OrderRef = { id: string; cardId: string; userId: string; stripeSessionId: string; status: Prisma.OrderGetPayload<object>["status"] };

const ref = { id: true, cardId: true, userId: true, stripeSessionId: true, status: true } as const;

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
