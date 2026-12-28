import { describe, expect, test } from "bun:test";
import { getLiveCard, markUnusedPaymentRefunded } from "@hbm/db";
import { fulfill, fulfillFromVisitor } from "../lib/fulfill";
import type { LogFields } from "../lib/log";
import { DAY, FakeGateway, buy, orderOf, useTestDb, withOrderUpdateRace } from "./support";

const ctx = useTestDb();

// The 20-way test below is 1000 settles, about 5000 queries. Measured: 0.8 s on an idle machine, and the time
// grows in step with the work (12 ms per round of 20, 1 round 34 ms) and with the load on Postgres and this
// process, not with the pool size (5 connections 0.9 s, 80 connections 0.5 s). The old 5 s limit left 6x
// headroom, and a busy machine used it up. 30 s still ends a real hang, which is all this limit is for.
const STRESS_TIMEOUT_MS = 30_000;

function setup() {
  const gateway = new FakeGateway();
  const lines: LogFields[] = [];
  const run = (sessionId: string) => fulfill({ db: ctx.db, gateway, log: (l) => lines.push(l) }, sessionId);
  return { gateway, lines, run };
}

test("a visitor with an invented session id costs no call to Stripe, and a buyer's own id settles", async () => {
  const { gateway } = setup();
  const { sessionId, cardId } = await buy(ctx.db, gateway);
  gateway.pay(sessionId);
  let calls = 0;
  const retrieve = gateway.retrieveSession.bind(gateway);
  gateway.retrieveSession = (id) => (calls++, retrieve(id));
  const visit = (id: string) => fulfillFromVisitor({ db: ctx.db, gateway, log: () => {} }, id);
  expect(await visit("cs_test_invented")).toEqual({ kind: "ignored", reason: "unknown_session" });
  expect(calls).toBe(0);
  expect(await visit(sessionId)).toMatchObject({ kind: "settled", cardId });
  expect(calls).toBeGreaterThan(0);
});

describe("fulfill", () => {
  test("a paid session marks the order paid, with the window counted from Stripe's payment time", async () => {
    const { gateway, run } = setup();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    const paidAt = new Date(Date.now() - 3 * DAY); // an old payment: the request time must not leak in
    const intent = gateway.pay(sessionId, paidAt);

    const outcome = await run(sessionId);
    expect(outcome).toEqual({ kind: "settled", cardId, orderStatus: "paid", changed: true });
    const order = await orderOf(ctx.db, sessionId);
    expect(order).toMatchObject({ status: "paid", paymentIntentId: intent, receiptUrl: `https://pay.stripe.test/receipts/${sessionId}` });
    expect(order.paidAt).toEqual(paidAt);
    expect(order.editableUntil).toEqual(new Date(paidAt.getTime() + 7 * DAY));
  });

  test("an unpaid session changes nothing", async () => {
    const { gateway, run } = setup();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    expect(await run(sessionId)).toEqual({ kind: "unpaid", cardId, orderStatus: "pending", sessionStatus: "open" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
  });

  test("running it twice changes nothing the second time", async () => {
    const { gateway, run } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    await run(sessionId);
    const first = await orderOf(ctx.db, sessionId);

    gateway.sessions.get(sessionId)!.paidAt = new Date(Date.now() + DAY); // even if Stripe's answer differed
    expect(await run(sessionId)).toMatchObject({ kind: "settled", orderStatus: "paid", changed: false });
    expect(await orderOf(ctx.db, sessionId)).toEqual(first);
  });

  test("ten concurrent runs change exactly one row", async () => {
    const { gateway, run } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => run(sessionId)));
    expect(outcomes.filter((o) => o.kind === "settled" && o.changed)).toHaveLength(1);
    expect(outcomes.every((o) => o.kind === "settled" && o.orderStatus === "paid")).toBe(true);
    expect(gateway.refunds).toEqual([]);
  });

  test("a second payment for a live card is refunded, and the first payment still holds", async () => {
    const { gateway, run } = setup();
    const first = await buy(ctx.db, gateway);
    const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
    gateway.pay(first.sessionId);
    const dupeIntent = gateway.pay(second.sessionId);
    await run(first.sessionId);

    expect(await run(second.sessionId)).toEqual({ kind: "duplicate_refunded", cardId: first.cardId });
    expect(gateway.refunds).toEqual([{ paymentIntentId: dupeIntent, key: `duplicate-${second.sessionId}` }]);
    expect(await orderOf(ctx.db, second.sessionId)).toMatchObject({ status: "refunded", paymentIntentId: dupeIntent, paidAt: null });
    expect((await orderOf(ctx.db, first.sessionId)).status).toBe("paid");
    const card = await ctx.db.card.findUniqueOrThrow({ where: { id: first.cardId } });
    expect(await getLiveCard(ctx.db, card.slug)).not.toBeNull();
  });

  test("a duplicate settled again, or ten times at once, is refunded under one key and ends the same", async () => {
    const { gateway, run } = setup();
    const first = await buy(ctx.db, gateway);
    const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
    gateway.pay(first.sessionId);
    gateway.pay(second.sessionId);
    await run(first.sessionId);

    await Promise.all(Array.from({ length: 10 }, () => run(second.sessionId)));
    expect(new Set(gateway.refunds.map((r) => r.key)).size).toBe(1);
    expect(await orderOf(ctx.db, second.sessionId)).toMatchObject({ status: "refunded" });
    const before = gateway.refunds.length;
    expect(await run(second.sessionId)).toMatchObject({ kind: "settled", orderStatus: "refunded", changed: false });
    expect(gateway.refunds).toHaveLength(before); // already refunded: no new refund call
  });

  test("a sibling refunds the duplicate after this call hit the unique index and before it classified", async () => {
    const { gateway, lines } = setup();
    const first = await buy(ctx.db, gateway);
    const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
    gateway.pay(first.sessionId);
    const intent = gateway.pay(second.sessionId);
    await fulfill({ db: ctx.db, gateway, log: () => {} }, first.sessionId);

    const raced = withOrderUpdateRace(ctx.db, async () => {
      await gateway.refundPayment(intent, `duplicate-${second.sessionId}`);
      await markUnusedPaymentRefunded(ctx.db, { stripeSessionId: second.sessionId, paymentIntentId: intent, receiptUrl: null });
    });
    const outcome = await fulfill({ db: raced, gateway, log: (l) => lines.push(l) }, second.sessionId);

    expect(outcome).toEqual({ kind: "settled", cardId: first.cardId, orderStatus: "refunded", changed: false });
    expect(gateway.refunds).toEqual([{ paymentIntentId: intent, key: `duplicate-${second.sessionId}` }]); // the sibling's, none from this call
    expect(lines).toHaveLength(1);
  });

  test("20 concurrent settles of a duplicate, 50 times over: one refund key, one log line per call, no error", async () => {
    const rounds = await Promise.all(
      Array.from({ length: 50 }, async () => {
        const { gateway, lines, run } = setup();
        const first = await buy(ctx.db, gateway);
        const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
        gateway.pay(first.sessionId);
        gateway.pay(second.sessionId);
        await run(first.sessionId);
        lines.length = 0;
        return { gateway, lines, run, first, second };
      }),
    );
    // Every card has 20 settles in flight at once, and the 50 cards share the pool.
    const outcomes = await Promise.all(rounds.map((r) => Promise.all(Array.from({ length: 20 }, () => r.run(r.second.sessionId)))));

    for (const [i, { gateway, lines, first, second }] of rounds.entries()) {
      expect(outcomes[i]!.every((o) => o.kind === "duplicate_refunded" || (o.kind === "settled" && o.orderStatus === "refunded" && !o.changed))).toBe(true);
      expect(new Set(gateway.refunds.map((r) => r.key))).toEqual(new Set([`duplicate-${second.sessionId}`]));
      expect(lines).toHaveLength(20);
      expect((await orderOf(ctx.db, second.sessionId)).status).toBe("refunded");
      expect((await orderOf(ctx.db, first.sessionId)).status).toBe("paid");
    }
  }, STRESS_TIMEOUT_MS);

  test("a crash after the refund and before the order update is repaired by the next run", async () => {
    const { gateway, run } = setup();
    const first = await buy(ctx.db, gateway);
    const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
    gateway.pay(first.sessionId);
    gateway.pay(second.sessionId);
    await run(first.sessionId);
    await gateway.refundPayment(gateway.sessions.get(second.sessionId)!.paymentIntentId!, `duplicate-${second.sessionId}`); // the lost run got this far
    expect(await run(second.sessionId)).toMatchObject({ kind: "duplicate_refunded" });
    expect((await orderOf(ctx.db, second.sessionId)).status).toBe("refunded");
  });

  test("a payment already refunded when its completion arrives does not leave the card live", async () => {
    const { gateway, run } = setup();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    gateway.sessions.get(sessionId)!.fullyRefunded = true;
    expect(await run(sessionId)).toEqual({ kind: "settled", cardId, orderStatus: "refunded", changed: true });
    const card = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
    expect(await getLiveCard(ctx.db, card.slug)).toBeNull();
  });

  test("a session Stripe does not know, one we did not make, and one for another order are ignored", async () => {
    const { gateway, run } = setup();
    expect(await run("cs_test_nope")).toEqual({ kind: "ignored", reason: "unknown_session" });

    gateway.sessions.set("cs_test_foreign", { id: "cs_test_foreign", status: "complete", paid: true, orderId: null, paymentIntentId: "pi_x", amountCents: 500, currency: "cad", paidAt: new Date(), receiptUrl: null, fullyRefunded: false });
    expect(await run("cs_test_foreign")).toEqual({ kind: "ignored", reason: "not_ours" });

    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    gateway.sessions.get(sessionId)!.orderId = crypto.randomUUID(); // metadata that does not match our order
    expect(await run(sessionId)).toEqual({ kind: "ignored", reason: "not_ours" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
  });

  test("a session of ours with no order row yet is reported, so a webhook can ask Stripe to retry", async () => {
    const { gateway, run } = setup();
    const session = await gateway.createSession({ orderId: crypto.randomUUID(), cardId: crypto.randomUUID(), email: "x@example.test", productName: "p", amountCents: 500, currency: "cad", successUrl: "", cancelUrl: "" });
    gateway.pay(session.id);
    expect(await run(session.id)).toEqual({ kind: "order_missing" });
  });

  test("an expired order is not revived by a late payment: the money goes back, once", async () => {
    const { gateway, run } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    await ctx.db.order.update({ where: { stripeSessionId: sessionId }, data: { status: "expired" } });
    gateway.pay(sessionId);
    expect(await run(sessionId)).toMatchObject({ kind: "rejected_refunded", reason: "late" });
    expect(await run(sessionId)).toMatchObject({ kind: "settled", orderStatus: "refunded", changed: false });
    expect(gateway.refunds.map((r) => r.key)).toEqual([`late-${sessionId}`]);
  });

  test("it writes one structured line per run, with no card contents or email", async () => {
    const { gateway, run, lines } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    await run(sessionId);
    await run(sessionId);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ evt: "fulfill", sessionId, outcome: "settled", changed: true });
    expect(lines[1]).toMatchObject({ evt: "fulfill", sessionId, outcome: "settled", changed: false });
    expect(JSON.stringify(lines)).not.toMatch(/@|Maya|recipient/i);
  });

  test("a Stripe outage surfaces as an error and changes nothing", async () => {
    const { gateway, run } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    gateway.retrieveError = new Error("connection reset");
    await expect(run(sessionId)).rejects.toThrow("connection reset");
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
    gateway.retrieveError = null;
    expect(await run(sessionId)).toMatchObject({ kind: "settled", changed: true });
  });
});
