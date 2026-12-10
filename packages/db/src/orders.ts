import { editableUntilFor } from "@hbm/spec";
import type { Db } from "./client";

export type CreatePendingOrderResult = { ok: true; orderId: string } | { ok: false; reason: "already_live" };

export async function createPendingOrder(
  db: Db,
  input: { cardId: string; userId: string; stripeSessionId: string; amountCents: number; currency: string },
): Promise<CreatePendingOrderResult> {
  const live = await db.order.findFirst({ where: { cardId: input.cardId, status: "paid" }, select: { id: true } });
  if (live) return { ok: false, reason: "already_live" };
  const order = await db.order.create({ data: { ...input, status: "pending" }, select: { id: true } });
  return { ok: true, orderId: order.id };
}

export type Changed = { changed: boolean };

/**
 * One conditional UPDATE, so the webhook and the success redirect can both call it, in any order or
 * at the same time, and exactly one of them changes the row.
 */
export async function markOrderPaid(
  db: Db,
  input: { stripeSessionId: string; paidAt: Date; receiptUrl: string | null },
): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId: input.stripeSessionId, status: "pending" },
    data: {
      status: "paid",
      paidAt: input.paidAt,
      editableUntil: editableUntilFor(input.paidAt),
      receiptUrl: input.receiptUrl,
    },
  });
  return { changed: count === 1 };
}

/** Only a paid order can be refunded. The row keeps `paidAt` and `editableUntil` as history. */
export async function markOrderRefunded(db: Db, stripeSessionId: string): Promise<Changed> {
  const { count } = await db.order.updateMany({
    where: { stripeSessionId, status: "paid" },
    data: { status: "refunded" },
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
