import { expect, test } from "bun:test";
import { createDraft, createPendingOrder, markOrderExpired, markOrderPaid, markOrderRefunded } from "../src";
import { demoSpec, makeUser, useTestDb } from "./helpers";

const ctx = useTestDb();

async function pending() {
  const owner = await makeUser(ctx.db);
  const card = await createDraft(ctx.db, owner.id, demoSpec());
  const stripeSessionId = "cs_exp_" + crypto.randomUUID();
  await createPendingOrder(ctx.db, { cardId: card.id, userId: owner.id, stripeSessionId, amountCents: 500, currency: "cad" });
  return stripeSessionId;
}
const status = async (id: string) => (await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId: id } })).status;

test("a pending order expires once", async () => {
  const id = await pending();
  expect(await markOrderExpired(ctx.db, id)).toEqual({ changed: true });
  expect(await markOrderExpired(ctx.db, id)).toEqual({ changed: false });
  expect(await status(id)).toBe("expired");
});

test("an expired order cannot be paid late", async () => {
  const id = await pending();
  await markOrderExpired(ctx.db, id);
  expect(await markOrderPaid(ctx.db, { stripeSessionId: id, paidAt: new Date(), receiptUrl: null })).toEqual({ changed: false, reason: "not_pending" });
  expect(await status(id)).toBe("expired");
});

test("a paid order cannot expire, and a pending order cannot be refunded", async () => {
  const paid = await pending();
  await markOrderPaid(ctx.db, { stripeSessionId: paid, paidAt: new Date(), receiptUrl: null });
  expect(await markOrderExpired(ctx.db, paid)).toEqual({ changed: false });
  expect(await status(paid)).toBe("paid");

  const open = await pending();
  expect(await markOrderRefunded(ctx.db, open)).toEqual({ changed: false });
  expect(await status(open)).toBe("pending");
});
