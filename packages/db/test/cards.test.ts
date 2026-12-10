import { describe, expect, test } from "bun:test";
import { ZodError } from "zod";
import {
  createDraft,
  createPendingOrder,
  getLiveCard,
  getOwnedCard,
  listCards,
  markOrderPaid,
  markOrderRefunded,
  saveSpec,
} from "../src";
import { demoCardSpec, demoSpec, makeUser, useTestDb } from "./helpers";

const ctx = useTestDb();

const DAY = 86_400_000;
const paidAt = new Date("2026-03-01T12:00:00.000Z");
const windowEnd = new Date(paidAt.getTime() + 7 * DAY);
let sessions = 0;

/** A card with a pending order. Call `pay` to make it live. */
async function setup() {
  const { db } = ctx;
  const owner = await makeUser(db);
  const card = await createDraft(db, owner.id, demoSpec());
  const stripeSessionId = `cs_${++sessions}_${crypto.randomUUID()}`;
  const order = await createPendingOrder(db, {
    cardId: card.id,
    userId: owner.id,
    stripeSessionId,
    amountCents: 500,
    currency: "cad",
  });
  expect(order.ok).toBe(true);
  const pay = () => markOrderPaid(db, { stripeSessionId, paidAt, receiptUrl: "https://stripe.test/r/1" });
  return { owner, card, stripeSessionId, pay };
}

describe("createDraft", () => {
  test("stores a parsed spec under a 22-character slug", async () => {
    const owner = await makeUser(ctx.db);
    const card = await createDraft(ctx.db, owner.id, demoSpec());
    expect(card.slug).toMatch(/^[0-9A-Za-z]{22}$/);
    const [listed] = await listCards(ctx.db, owner.id);
    expect(listed.spec).toEqual(demoCardSpec());
    expect(listed.editState).toEqual({ kind: "draft" });
  });

  test("rejects an invalid spec and writes nothing", async () => {
    const owner = await makeUser(ctx.db);
    const bad = { ...demoSpec(), recipient: { name: "A".repeat(21), age: 5 } };
    await expect(createDraft(ctx.db, owner.id, bad)).rejects.toBeInstanceOf(ZodError);
    expect(await listCards(ctx.db, owner.id)).toEqual([]);
  });
});

describe("markOrderPaid", () => {
  test("running twice changes one row once and keeps its dates", async () => {
    const { pay, stripeSessionId } = await setup();
    expect(await pay()).toEqual({ changed: true });
    const first = await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId } });
    expect(first.status).toBe("paid");
    expect(first.paidAt).toEqual(paidAt);
    expect(first.editableUntil).toEqual(windowEnd);

    const later = await markOrderPaid(ctx.db, {
      stripeSessionId,
      paidAt: new Date(paidAt.getTime() + 3 * DAY),
      receiptUrl: "https://stripe.test/r/other",
    });
    expect(later).toEqual({ changed: false });
    const second = await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId } });
    expect(second).toEqual(first);
  });

  test("ten concurrent calls change exactly one row", async () => {
    const { pay, stripeSessionId } = await setup();
    const results = await Promise.all(Array.from({ length: 10 }, pay));
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    const order = await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId } });
    expect(order.editableUntil).toEqual(windowEnd);
  });

  test("an unknown session changes nothing", async () => {
    expect(await markOrderPaid(ctx.db, { stripeSessionId: "cs_nope", paidAt, receiptUrl: null })).toEqual({
      changed: false,
    });
  });
});

describe("one paid order per card", () => {
  test("a second pending order cannot also become paid", async () => {
    const { card, owner, pay } = await setup();
    await createPendingOrder(ctx.db, {
      cardId: card.id,
      userId: owner.id,
      stripeSessionId: "cs_second_" + crypto.randomUUID(),
      amountCents: 500,
      currency: "cad",
    });
    await pay();
    const second = await ctx.db.order.findFirstOrThrow({ where: { cardId: card.id, status: "pending" } });
    await expect(
      markOrderPaid(ctx.db, { stripeSessionId: second.stripeSessionId, paidAt, receiptUrl: null }),
    ).rejects.toThrow();
    expect(await ctx.db.order.count({ where: { cardId: card.id, status: "paid" } })).toBe(1);
    expect((await ctx.db.order.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("pending");
  });

  test("the database rejects a second paid order inserted directly", async () => {
    const { card, owner, pay } = await setup();
    await pay();
    await expect(
      Promise.resolve(ctx.db.order.create({
        data: {
          cardId: card.id,
          userId: owner.id,
          stripeSessionId: "cs_direct_" + crypto.randomUUID(),
          amountCents: 500,
          currency: "cad",
          status: "paid",
          paidAt,
          editableUntil: windowEnd,
        },
      })),
    ).rejects.toThrow();
  });

  test("a refunded order does not block a new paid order", async () => {
    const { card, owner, pay, stripeSessionId } = await setup();
    await pay();
    await markOrderRefunded(ctx.db, stripeSessionId);
    const again = "cs_again_" + crypto.randomUUID();
    await createPendingOrder(ctx.db, { cardId: card.id, userId: owner.id, stripeSessionId: again, amountCents: 500, currency: "cad" });
    expect(await markOrderPaid(ctx.db, { stripeSessionId: again, paidAt, receiptUrl: null })).toEqual({ changed: true });
  });

  test("a paid order without dates is rejected", async () => {
    const { card, owner } = await setup();
    await expect(
      Promise.resolve(ctx.db.order.create({
        data: {
          cardId: card.id,
          userId: owner.id,
          stripeSessionId: "cs_nodates_" + crypto.randomUUID(),
          amountCents: 500,
          currency: "cad",
          status: "paid",
        },
      })),
    ).rejects.toThrow();
  });
});

describe("getLiveCard and refunds", () => {
  test("a card is live only while it has a paid order", async () => {
    const { card, pay, stripeSessionId } = await setup();
    expect(await getLiveCard(ctx.db, card.slug)).toBeNull();
    await pay();
    expect(await getLiveCard(ctx.db, card.slug)).toEqual(demoCardSpec());

    expect(await markOrderRefunded(ctx.db, stripeSessionId)).toEqual({ changed: true });
    expect(await getLiveCard(ctx.db, card.slug)).toBeNull();
    expect(await markOrderRefunded(ctx.db, stripeSessionId)).toEqual({ changed: false });
  });

  test("an unknown slug is not live", async () => {
    expect(await getLiveCard(ctx.db, "x".repeat(22))).toBeNull();
  });

  test("listCards shows the order and editState change", async () => {
    const { owner, card, pay, stripeSessionId } = await setup();
    const before = (await listCards(ctx.db, owner.id)).find((c) => c.id === card.id)!;
    expect(before.editState).toEqual({ kind: "draft" });
    expect(before.orders.map((o) => o.status)).toEqual(["pending"]);

    await pay();
    const live = (await listCards(ctx.db, owner.id, new Date(paidAt.getTime() + DAY))).find((c) => c.id === card.id)!;
    expect(live.editState).toEqual({ kind: "open", until: windowEnd });
    expect(live.orders.map((o) => o.status)).toEqual(["paid"]);

    await markOrderRefunded(ctx.db, stripeSessionId);
    const refunded = (await listCards(ctx.db, owner.id, new Date(paidAt.getTime() + DAY))).find((c) => c.id === card.id)!;
    expect(refunded.editState).toEqual({ kind: "draft" });
    expect(refunded.orders.map((o) => o.status)).toEqual(["refunded"]);
  });

  test("listCards returns newest first and only the owner's cards", async () => {
    const owner = await makeUser(ctx.db);
    const other = await makeUser(ctx.db);
    const a = await createDraft(ctx.db, owner.id, demoSpec());
    await Bun.sleep(5);
    const b = await createDraft(ctx.db, owner.id, demoSpec());
    await createDraft(ctx.db, other.id, demoSpec());
    expect((await listCards(ctx.db, owner.id)).map((c) => c.id)).toEqual([b.id, a.id]);
  });
});

describe("createPendingOrder", () => {
  test("refuses a card that is already live", async () => {
    const { card, owner, pay } = await setup();
    await pay();
    const result = await createPendingOrder(ctx.db, {
      cardId: card.id,
      userId: owner.id,
      stripeSessionId: "cs_late_" + crypto.randomUUID(),
      amountCents: 500,
      currency: "cad",
    });
    expect(result).toEqual({ ok: false, reason: "already_live" });
    expect(await ctx.db.order.count({ where: { cardId: card.id } })).toBe(1);
  });
});

describe("saveSpec", () => {
  const edited = () => ({ ...demoSpec(), recipient: { name: "Edited", age: 9 } });
  const nameOf = async (ownerId: string, id: string) =>
    (await listCards(ctx.db, ownerId)).find((c) => c.id === id)!.spec.recipient.name;

  test("a draft is editable at any time", async () => {
    const { owner, card } = await setup();
    const far = new Date("2099-01-01T00:00:00.000Z");
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: far })).toEqual({ ok: true });
    expect(await nameOf(owner.id, card.id)).toBe("Edited");
  });

  test("a paid card is editable until editableUntil and closed from then on", async () => {
    const { owner, card, pay } = await setup();
    await pay();
    const save = (now: Date, spec: unknown = edited()) =>
      saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec, now });
    const justBefore = new Date(windowEnd.getTime() - 1);

    expect(await save(justBefore)).toEqual({ ok: true });
    expect(await nameOf(owner.id, card.id)).toBe("Edited");

    expect(await save(windowEnd, { ...demoSpec(), recipient: { name: "TooLate", age: 9 } })).toEqual({
      ok: false,
      reason: "closed",
    });
    expect(await nameOf(owner.id, card.id)).toBe("Edited");
  });

  test("a refunded card is a draft again and editable", async () => {
    const { owner, card, pay, stripeSessionId } = await setup();
    await pay();
    await markOrderRefunded(ctx.db, stripeSessionId);
    const far = new Date(windowEnd.getTime() + 30 * DAY);
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: far })).toEqual({ ok: true });
  });

  test("another user is not_owner and nothing changes", async () => {
    const { card, owner } = await setup();
    const stranger = await makeUser(ctx.db);
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: stranger.id, spec: edited(), now: paidAt })).toEqual({
      ok: false,
      reason: "not_owner",
    });
    expect(await nameOf(owner.id, card.id)).toBe("Sam");
  });

  test("an unknown card is not_found", async () => {
    const owner = await makeUser(ctx.db);
    expect(
      await saveSpec(ctx.db, { cardId: crypto.randomUUID(), ownerId: owner.id, spec: edited(), now: paidAt }),
    ).toEqual({ ok: false, reason: "not_found" });
  });

  test("an invalid spec is rejected and the stored spec is untouched", async () => {
    const { owner, card } = await setup();
    const bad = { ...demoSpec(), v: 2 };
    await expect(saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: bad, now: paidAt })).rejects.toBeInstanceOf(ZodError);
    expect(await nameOf(owner.id, card.id)).toBe("Sam");
  });
});

describe("getOwnedCard", () => {
  test("returns the owner's card with its derived editState", async () => {
    const { owner, card, pay } = await setup();
    const draft = await getOwnedCard(ctx.db, owner.id, card.id, paidAt);
    expect(draft?.id).toBe(card.id);
    expect(draft?.slug).toBe(card.slug);
    expect(draft?.editState).toEqual({ kind: "draft" });
    expect(draft).not.toHaveProperty("ownerId");

    await pay();
    expect((await getOwnedCard(ctx.db, owner.id, card.id, paidAt))?.editState).toEqual({ kind: "open", until: windowEnd });
    expect((await getOwnedCard(ctx.db, owner.id, card.id, windowEnd))?.editState).toEqual({ kind: "closed" });
  });

  test("another user's card and an unknown id are both null", async () => {
    const { card } = await setup();
    const stranger = await makeUser(ctx.db);
    expect(await getOwnedCard(ctx.db, stranger.id, card.id)).toBeNull();
    expect(await getOwnedCard(ctx.db, stranger.id, crypto.randomUUID())).toBeNull();
    expect(await getOwnedCard(ctx.db, stranger.id, "not-a-uuid")).toBeNull();
  });
});
