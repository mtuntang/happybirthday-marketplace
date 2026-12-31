import { describe, expect, test } from "bun:test";
import { ZodError } from "zod";
import {
  createDraft,
  createPendingOrder,
  findOrderByPaymentIntent,
  getLiveCard,
  getOwnedCard,
  getOwnedCardAsStored,
  listCards,
  listPendingSessionIds,
  markOpened,
  markUnusedPaymentRefunded,
  markOrderExpired,
  markOrderPaid,
  markOrderRefunded,
  saveSpec,
  specRevision,
} from "../src";
import { UnreadableCardError } from "../src";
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
    expect(later).toEqual({ changed: false, reason: "not_pending" });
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
      reason: "not_pending",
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
    expect(await markOrderPaid(ctx.db, { stripeSessionId: second.stripeSessionId, paidAt, receiptUrl: null })).toEqual({
      changed: false,
      reason: "double_payment",
    });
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

describe("getLiveCard: a paid card that cannot be read", () => {
  test("throws an error that names the card and the fault, and nothing the buyer wrote", async () => {
    const { card, pay } = await setup();
    await pay();
    await ctx.db.card.update({ where: { id: card.id }, data: { spec: { ...demoSpec(), v: 99, recipient: { name: "QzSecretName", age: 7 } } } });
    const error = await getLiveCard(ctx.db, card.slug).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnreadableCardError);
    expect((error as UnreadableCardError).cardId).toBe(card.id);
    expect((error as UnreadableCardError).reason).toMatch(/^v: /);
    expect(String(error)).not.toContain("QzSecretName");
  });

  test("an unpaid card that cannot be read is still just null", async () => {
    const { card } = await setup();
    await ctx.db.card.update({ where: { id: card.id }, data: { spec: { v: 99 } } });
    expect(await getLiveCard(ctx.db, card.slug)).toBeNull();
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

describe("createPendingOrder ownership", () => {
  test("a buyer who does not own the card gets not_owner and no order", async () => {
    const { card } = await setup();
    const stranger = await makeUser(ctx.db);
    const result = await createPendingOrder(ctx.db, {
      cardId: card.id,
      userId: stranger.id,
      stripeSessionId: "cs_stranger_" + crypto.randomUUID(),
      amountCents: 500,
      currency: "cad",
    });
    expect(result).toEqual({ ok: false, reason: "not_owner" });
    expect(await ctx.db.order.count({ where: { cardId: card.id } })).toBe(1);
  });

  test("a card that does not exist is not_owner too, so ids cannot be probed", async () => {
    const owner = await makeUser(ctx.db);
    const result = await createPendingOrder(ctx.db, {
      cardId: crypto.randomUUID(),
      userId: owner.id,
      stripeSessionId: "cs_ghost_" + crypto.randomUUID(),
      amountCents: 500,
      currency: "cad",
    });
    expect(result).toEqual({ ok: false, reason: "not_owner" });
  });

  test("the caller can choose the order id", async () => {
    const owner = await makeUser(ctx.db);
    const card = await createDraft(ctx.db, owner.id, demoSpec());
    const id = crypto.randomUUID();
    const result = await createPendingOrder(ctx.db, { id, cardId: card.id, userId: owner.id, stripeSessionId: "cs_id_" + id, amountCents: 500, currency: "cad" });
    expect(result).toEqual({ ok: true, orderId: id });
  });
});

describe("payment intents", () => {
  test("markOrderPaid saves the payment intent, and findOrderByPaymentIntent finds the order", async () => {
    const { card, stripeSessionId } = await setup();
    const paymentIntentId = "pi_" + crypto.randomUUID();
    expect(await markOrderPaid(ctx.db, { stripeSessionId, paidAt, receiptUrl: null, paymentIntentId })).toEqual({ changed: true });
    expect(await findOrderByPaymentIntent(ctx.db, paymentIntentId)).toMatchObject({ cardId: card.id, stripeSessionId, status: "paid" });
    expect(await findOrderByPaymentIntent(ctx.db, "pi_unknown")).toBeNull();
  });

  test("a pending order paid twice over (a duplicate) goes straight to refunded and keeps no window", async () => {
    const { card, owner, pay } = await setup();
    const dupe = "cs_dupe_" + crypto.randomUUID();
    await createPendingOrder(ctx.db, { cardId: card.id, userId: owner.id, stripeSessionId: dupe, amountCents: 500, currency: "cad" });
    await pay();
    const paymentIntentId = "pi_" + crypto.randomUUID();
    const input = { stripeSessionId: dupe, paymentIntentId, receiptUrl: null };
    expect(await markUnusedPaymentRefunded(ctx.db, input)).toEqual({ changed: true });
    expect(await markUnusedPaymentRefunded(ctx.db, input)).toEqual({ changed: false });
    const order = await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId: dupe } });
    expect(order).toMatchObject({ status: "refunded", paymentIntentId, paidAt: null, editableUntil: null });
    expect((await listCards(ctx.db, owner.id)).find((c) => c.id === card.id)!.editState.kind).not.toBe("draft"); // the first payment still holds
  });

  test("listPendingSessionIds returns this buyer's unpaid sessions for the card, oldest first", async () => {
    const { card, owner, stripeSessionId } = await setup();
    const second = "cs_second_" + crypto.randomUUID();
    await createPendingOrder(ctx.db, { cardId: card.id, userId: owner.id, stripeSessionId: second, amountCents: 500, currency: "cad" });
    expect(await listPendingSessionIds(ctx.db, { cardId: card.id, userId: owner.id })).toEqual([stripeSessionId, second]);
    await markOrderExpired(ctx.db, stripeSessionId);
    expect(await listPendingSessionIds(ctx.db, { cardId: card.id, userId: owner.id })).toEqual([second]);
  });
});

describe("saveSpec", () => {
  const edited = () => ({ ...demoSpec(), recipient: { name: "Edited", age: 9 } });
  const nameOf = async (ownerId: string, id: string) =>
    (await listCards(ctx.db, ownerId)).find((c) => c.id === id)!.spec!.recipient.name;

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

  test("a save that names an old revision is refused and the stored card stays", async () => {
    const { owner, card, pay } = await setup();
    const first = specRevision(demoSpec());
    const other = { ...demoSpec(), recipient: { name: "OtherTab", age: 9 } };
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: other, now: new Date(), baseRev: first })).toEqual({ ok: true });
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: new Date(), baseRev: first })).toEqual({ ok: false, reason: "changed" });
    expect(await nameOf(owner.id, card.id)).toBe("OtherTab");
    // The newest revision is accepted, and so is a save with no revision (an older page).
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: new Date(), baseRev: specRevision(other) })).toEqual({ ok: true });
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: other, now: new Date() })).toEqual({ ok: true });
    // A payment or a recipient opening the card moves `updatedAt`, not the content, so it refuses nothing.
    await pay();
    await markOpened(ctx.db, card.slug, null);
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: new Date(paidAt.getTime() + DAY), baseRev: specRevision(other) })).toEqual({ ok: true });
  });

  test("a retry of a save that already landed is not refused", async () => {
    const { owner, card } = await setup();
    const first = specRevision(demoSpec());
    for (let i = 0; i < 2; i++) expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: edited(), now: new Date(), baseRev: first })).toEqual({ ok: true });
    expect(await nameOf(owner.id, card.id)).toBe("Edited");
  });

  test("two saves at once from the same revision: one lands, the other is refused", async () => {
    const { owner, card } = await setup();
    const first = specRevision(demoSpec());
    const results = await Promise.all(["A", "B", "C"].map((name) => saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: { ...demoSpec(), recipient: { name, age: 9 } }, now: new Date(), baseRev: first })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === "changed")).toHaveLength(2);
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

describe("markOpened", () => {
  test("counts the first start by someone else, once, and never the owner's or a draft's", async () => {
    const { owner, card, pay } = await setup();
    const openedAt = async () => (await listCards(ctx.db, owner.id))[0]!.openedAt;
    expect(await markOpened(ctx.db, card.slug, null), "not paid").toBe(false);
    await pay();
    expect(await markOpened(ctx.db, card.slug, owner.id)).toBe(false);
    expect(await openedAt()).toBeNull();

    const first = new Date("2026-03-01T10:00:00Z");
    const stranger = await makeUser(ctx.db);
    const answers = await Promise.all([markOpened(ctx.db, card.slug, null, first), markOpened(ctx.db, card.slug, stranger.id, first)]);
    expect(answers.filter(Boolean), "two people at the same moment").toHaveLength(1);
    expect(await markOpened(ctx.db, card.slug, null, new Date("2026-03-05T10:00:00Z"))).toBe(false);
    expect(await openedAt()).toEqual(first);
  });
});

describe("a card this version cannot read", () => {
  const damaged = async () => {
    const owner = await makeUser(ctx.db);
    const card = await createDraft(ctx.db, owner.id, demoSpec());
    const stored = { ...demoSpec(), recipient: { name: ["Mia"], age: 7 }, message: { body: "Cake.", from: "x".repeat(30) } };
    await ctx.db.card.update({ where: { id: card.id }, data: { spec: stored } });
    return { owner, card, stored };
  };

  test("My Cards lists the parts that cannot be read, and none for a card that can be", async () => {
    const { owner, card } = await damaged();
    const fine = await createDraft(ctx.db, owner.id, demoSpec());
    const cards = await listCards(ctx.db, owner.id);
    expect(cards.find((c) => c.id === card.id)).toMatchObject({ spec: null, lost: ["name", "message"] });
    expect(cards.find((c) => c.id === fine.id)).toMatchObject({ lost: [] });
  });

  test("a card with nothing readable is lost as a whole", async () => {
    const { owner, card } = await damaged();
    await ctx.db.card.update({ where: { id: card.id }, data: { spec: { v: 99 } } });
    expect((await listCards(ctx.db, owner.id))[0]!.lost).toEqual(["card"]);
  });

  test("the owner gets it as stored, and a stranger gets what a missing card gives", async () => {
    const { owner, card, stored } = await damaged();
    const found = await getOwnedCardAsStored(ctx.db, owner.id, card.id);
    expect(found).toMatchObject({ id: card.id, spec: null, stored, editState: { kind: "draft" } });
    const stranger = await makeUser(ctx.db);
    expect(await getOwnedCardAsStored(ctx.db, stranger.id, card.id)).toBeNull();
    expect(await getOwnedCardAsStored(ctx.db, owner.id, crypto.randomUUID())).toBeNull();
  });

  test("the strict read names the card and the fault, so the caller can tell it from a missing card", async () => {
    const { owner, card } = await damaged();
    const error = await getOwnedCard(ctx.db, owner.id, card.id).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnreadableCardError);
    expect((error as UnreadableCardError).cardId).toBe(card.id);
    expect(String(error)).not.toContain("x".repeat(30));
  });

  test("a repaired card is stored over it, and then reads", async () => {
    const { owner, card } = await damaged();
    const { salvageCardSpec } = await import("@hbm/spec");
    const { spec, lost } = salvageCardSpec((await getOwnedCardAsStored(ctx.db, owner.id, card.id))!.stored, card.id);
    expect(lost).toEqual(["name", "message"]);
    expect(await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec, now: new Date() })).toEqual({ ok: true });
    expect((await getOwnedCard(ctx.db, owner.id, card.id))!.spec).toEqual(spec);
  });
});
