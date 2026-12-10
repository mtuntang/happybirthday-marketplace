import { describe, expect, test } from "bun:test";
import { createDraft, createPendingOrder, markOrderDuplicateRefunded, markOrderPaid, markOrderRefunded } from "../src";
import type { Db } from "../src";
import { demoSpec, makeUser, useTestDb, withOrderUpdateRace } from "./helpers";

const ctx = useTestDb();

/** A card with a pending order, and the owner. `onCard` adds another pending order to a card that has one. */
async function pending(onCard?: { id: string; ownerId: string }) {
  const ownerId = onCard?.ownerId ?? (await makeUser(ctx.db)).id;
  const id = onCard?.id ?? (await createDraft(ctx.db, ownerId, demoSpec())).id;
  const stripeSessionId = `cs_${crypto.randomUUID()}`;
  const r = await createPendingOrder(ctx.db, { cardId: id, userId: ownerId, stripeSessionId, amountCents: 500, currency: "cad" });
  if (!r.ok) throw new Error(r.reason);
  return { card: { id, ownerId }, stripeSessionId };
}

const pay = (db: Db, stripeSessionId: string, paymentIntentId?: string) =>
  markOrderPaid(db, { stripeSessionId, paidAt: new Date(), receiptUrl: null, paymentIntentId });

/** A card whose order `live` is paid and whose order `dupe` is pending: the shape of a double payment. */
async function doublePaid() {
  const first = await pending();
  const second = await pending(first.card);
  expect(await pay(ctx.db, first.stripeSessionId)).toEqual({ changed: true });
  return { live: first.stripeSessionId, dupe: second.stripeSessionId };
}

const refundAsSibling = (stripeSessionId: string) => async () => {
  await markOrderDuplicateRefunded(ctx.db, { stripeSessionId, paymentIntentId: `pi_${stripeSessionId}`, receiptUrl: null });
};

describe("markOrderPaid when the card already has a paid order", () => {
  test("a duplicate still pending is a double payment", async () => {
    const { dupe } = await doublePaid();
    expect(await pay(ctx.db, dupe)).toEqual({ changed: false, reason: "double_payment" });
  });

  test("a sibling refunds the duplicate between the unique violation and the classification", async () => {
    const { dupe } = await doublePaid();
    const raced = withOrderUpdateRace(ctx.db, refundAsSibling(dupe));
    expect(await pay(raced, dupe)).toEqual({ changed: false, reason: "not_pending" });
    expect(await pay(ctx.db, dupe)).toEqual({ changed: false, reason: "not_pending" });
  });

  test("the paid order is refunded between the unique violation and the classification", async () => {
    const { live, dupe } = await doublePaid();
    const raced = withOrderUpdateRace(ctx.db, async () => {
      await markOrderRefunded(ctx.db, live);
    });
    expect(await pay(raced, dupe)).toEqual({ changed: false, reason: "double_payment" }); // the card was live when this payment settled
  });

  test("a unique violation on another column still surfaces", async () => {
    const taken = await pending();
    expect(await pay(ctx.db, taken.stripeSessionId, "pi_taken")).toEqual({ changed: true });
    const other = await pending(); // its own card, so only the payment intent collides
    await expect(pay(ctx.db, other.stripeSessionId, "pi_taken")).rejects.toMatchObject({ code: "P2002", meta: { target: ["paymentIntentId"] } });
  });
});
