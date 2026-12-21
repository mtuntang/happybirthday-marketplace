import { describe, expect, test } from "bun:test";
import { canReadCardAssets, createDraft, createPendingOrder, markOrderPaid, markOrderRefunded, readableCardSpec } from "../src";
import { demoSpec, makeUser, useTestDb } from "./helpers";

const ctx = useTestDb();

async function card() {
  const owner = await makeUser(ctx.db);
  const { id } = await createDraft(ctx.db, owner.id, demoSpec());
  const stripeSessionId = `cs_assets_${crypto.randomUUID()}`;
  await createPendingOrder(ctx.db, { cardId: id, userId: owner.id, stripeSessionId, amountCents: 500, currency: "cad" });
  return { owner, id, stripeSessionId };
}

describe("readableCardSpec", () => {
  test("gives the spec under the same rule as canReadCardAssets", async () => {
    const { owner, id, stripeSessionId } = await card();
    const stranger = await makeUser(ctx.db);
    expect((await readableCardSpec(ctx.db, { cardId: id, userId: owner.id }))?.recipient.name).toBe(demoSpec().recipient.name);
    expect(await readableCardSpec(ctx.db, { cardId: id, userId: stranger.id })).toBeNull();
    expect(await readableCardSpec(ctx.db, { cardId: id, userId: null })).toBeNull();

    await markOrderPaid(ctx.db, { stripeSessionId, paidAt: new Date(), receiptUrl: null });
    expect(await readableCardSpec(ctx.db, { cardId: id, userId: null })).not.toBeNull();
    await markOrderRefunded(ctx.db, stripeSessionId);
    expect(await readableCardSpec(ctx.db, { cardId: id, userId: null })).toBeNull();
    expect(await readableCardSpec(ctx.db, { cardId: crypto.randomUUID(), userId: owner.id })).toBeNull();
  });
});

describe("canReadCardAssets", () => {
  test("an unpaid card is readable by its owner and nobody else", async () => {
    const { owner, id } = await card();
    const stranger = await makeUser(ctx.db);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: owner.id })).toBe(true);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: stranger.id })).toBe(false);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: null })).toBe(false);
  });

  test("a paid card is readable by anyone, and a refund closes it to everyone but the owner", async () => {
    const { owner, id, stripeSessionId } = await card();
    const stranger = await makeUser(ctx.db);
    await markOrderPaid(ctx.db, { stripeSessionId, paidAt: new Date(), receiptUrl: null });
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: null })).toBe(true);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: stranger.id })).toBe(true);

    await markOrderRefunded(ctx.db, stripeSessionId);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: null })).toBe(false);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: stranger.id })).toBe(false);
    expect(await canReadCardAssets(ctx.db, { cardId: id, userId: owner.id })).toBe(true);
  });

  test("a card that does not exist is not readable", async () => {
    expect(await canReadCardAssets(ctx.db, { cardId: crypto.randomUUID(), userId: null })).toBe(false);
  });

  test("another card's paid order does not open this card", async () => {
    const a = await card();
    const b = await card();
    await markOrderPaid(ctx.db, { stripeSessionId: b.stripeSessionId, paidAt: new Date(), receiptUrl: null });
    expect(await canReadCardAssets(ctx.db, { cardId: a.id, userId: null })).toBe(false);
  });
});
