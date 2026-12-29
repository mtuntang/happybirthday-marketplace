import { expect, test } from "bun:test";
import { addTally, createDraft, createPendingOrder, markOrderPaid, markOrderRefunded, outreachSince } from "../src";
import { demoSpec, makeUser, useTestDb } from "./helpers";

const ctx = useTestDb();
const at = (day: string) => new Date(`${day}T23:30:00.000Z`);

async function sell(viaCard: boolean, paidAt: Date) {
  const owner = await makeUser(ctx.db);
  const card = await createDraft(ctx.db, owner.id, demoSpec(), viaCard);
  const stripeSessionId = `cs_${crypto.randomUUID()}`;
  await createPendingOrder(ctx.db, { cardId: card.id, userId: owner.id, stripeSessionId, amountCents: 800, currency: "cad" });
  await markOrderPaid(ctx.db, { stripeSessionId, paidAt, receiptUrl: null });
  return stripeSessionId;
}

test("counts add up by day, also at the same moment, and older days are left out", async () => {
  await Promise.all(Array.from({ length: 10 }, () => addTally(ctx.db, "opened", at("2026-03-02"))));
  await addTally(ctx.db, "opened", at("2026-03-03"));
  await addTally(ctx.db, "finished", at("2026-03-03"));
  await addTally(ctx.db, "opened", at("2026-02-01"));
  expect(await outreachSince(ctx.db, new Date("2026-03-01"))).toMatchObject({ opened: 11, finished: 1, make_tapped: 0 });
  expect(await ctx.db.tally.count(), "one row for each day and event").toBe(4);
});

test("a sale from a card is counted apart, and a refunded one is no sale", async () => {
  const now = new Date();
  const since = new Date(now.getTime() - 86_400_000);
  await sell(false, now);
  await sell(true, now);
  await markOrderRefunded(ctx.db, await sell(true, now));
  const drafted = await makeUser(ctx.db);
  await createDraft(ctx.db, drafted.id, demoSpec(), true); // saved and never bought
  expect(await outreachSince(ctx.db, since)).toMatchObject({ bought: 2, madeFromCard: 3, boughtFromCard: 1 });
});
