import { describe, expect, test } from "bun:test";
import { getLiveCard } from "@hbm/db";
import Stripe from "stripe";
import type { LogFields } from "../lib/log";
import { startCheckout } from "../lib/checkout";
import { processWebhook } from "../lib/webhook";
import { FakeGateway, buy, orderOf, useTestDb } from "./support";

const ctx = useTestDb();
const SECRET = "whsec_unit_test_secret";
const stripe = new Stripe("sk_test_unit_never_used");

function setup() {
  const gateway = new FakeGateway();
  const lines: LogFields[] = [];
  const deliver = (request: Request, secret = SECRET) => processWebhook(request, { db: ctx.db, gateway, webhookSecret: secret, log: (l) => lines.push(l) });
  return { gateway, lines, deliver };
}

/** A webhook request signed with the real SDK's signing code, as Stripe sends it. */
async function signed(type: string, object: Record<string, unknown>, { id = `evt_${crypto.randomUUID()}`, secret = SECRET } = {}) {
  const payload = JSON.stringify({ id, object: "event", type, created: Math.floor(Date.now() / 1000), data: { object } });
  const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret });
  return { payload, header, id, request: () => new Request("http://app.test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header }, body: payload }) };
}

const completed = (sessionId: string) => ({ id: sessionId, object: "checkout.session", payment_status: "paid", metadata: {} });

describe("signature", () => {
  test("a validly signed completion is processed", async () => {
    const { gateway, deliver } = setup();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const res = await deliver((await signed("checkout.session.completed", completed(sessionId))).request());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "settled" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
    const card = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
    expect(await getLiveCard(ctx.db, card.slug)).not.toBeNull();
  });

  test("a tampered body is refused with 400 and changes nothing", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const good = await signed("checkout.session.completed", completed(sessionId));
    const tampered = new Request("http://app.test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": good.header }, body: good.payload.replace("paid", "pAid") });
    expect((await deliver(tampered)).status).toBe(400);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
  });

  test("the wrong secret, a missing header and a malformed header are all 400", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const event = await signed("checkout.session.completed", completed(sessionId), { secret: "whsec_someone_else" });
    expect((await deliver(event.request())).status).toBe(400);
    expect((await deliver(new Request("http://app.test/w", { method: "POST", body: event.payload }))).status).toBe(400);
    expect((await deliver(new Request("http://app.test/w", { method: "POST", headers: { "stripe-signature": "garbage" }, body: event.payload }))).status).toBe(400);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
  });

  test("an old signature is refused, so a captured request cannot be replayed later", async () => {
    const { deliver } = setup();
    const payload = JSON.stringify({ id: "evt_old", object: "event", type: "checkout.session.completed", data: { object: completed("cs_test_x") } });
    const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: SECRET, timestamp: Math.floor(Date.now() / 1000) - 3600 });
    expect((await deliver(new Request("http://app.test/w", { method: "POST", headers: { "stripe-signature": header }, body: payload }))).status).toBe(400);
  });
});

describe("events", () => {
  test("the same event delivered twice leaves one state", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const event = await signed("checkout.session.completed", completed(sessionId));
    expect(await (await deliver(event.request())).json()).toMatchObject({ outcome: "settled" });
    const first = await orderOf(ctx.db, sessionId);
    const replay = await deliver(event.request());
    expect(replay.status).toBe(200);
    expect(await orderOf(ctx.db, sessionId)).toEqual(first);
  });

  test("async_payment_succeeded fulfills like completed", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    expect((await deliver((await signed("checkout.session.async_payment_succeeded", completed(sessionId))).request())).status).toBe(200);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
  });

  test("a completed but unpaid session (a slow payment method) waits", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.sessions.get(sessionId)!.status = "complete";
    expect(await (await deliver((await signed("checkout.session.completed", { ...completed(sessionId), payment_status: "unpaid" })).request())).json()).toMatchObject({ outcome: "unpaid" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
  });

  test("an expired session expires its order, and only a pending one", async () => {
    const { gateway, deliver } = setup();
    const pending = await buy(ctx.db, gateway);
    const paid = await buy(ctx.db, gateway);
    gateway.pay(paid.sessionId);
    await deliver((await signed("checkout.session.completed", completed(paid.sessionId))).request());

    expect(await (await deliver((await signed("checkout.session.expired", { id: pending.sessionId, object: "checkout.session" })).request())).json()).toMatchObject({ outcome: "expired" });
    expect((await orderOf(ctx.db, pending.sessionId)).status).toBe("expired");
    await deliver((await signed("checkout.session.expired", { id: paid.sessionId, object: "checkout.session" })).request());
    expect((await orderOf(ctx.db, paid.sessionId)).status).toBe("paid");
  });

  test("a slow payment that fails frees the card, so the buyer can check out again", async () => {
    const { gateway, deliver } = setup();
    const { owner, cardId, sessionId } = await buy(ctx.db, gateway);
    const again = () => startCheckout({ db: ctx.db, gateway, log: () => {} }, { userId: owner.id, email: "buyer@example.test", cardId, origin: "https://app.test", country: null });
    gateway.sessions.get(sessionId)!.status = "complete"; // and unpaid, for good
    expect((await again()).kind).toBe("payment_in_progress");

    const failed = await signed("checkout.session.async_payment_failed", { id: sessionId, object: "checkout.session", payment_status: "unpaid" });
    expect(await (await deliver(failed.request())).json()).toMatchObject({ outcome: "expired" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("expired");
    expect((await again()).kind).toBe("redirect");
  });

  test("a refund takes the card down, and a replay of it changes nothing", async () => {
    const { gateway, deliver } = setup();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    const intent = gateway.pay(sessionId);
    await deliver((await signed("checkout.session.completed", completed(sessionId))).request());
    const card = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
    expect(await getLiveCard(ctx.db, card.slug)).not.toBeNull();

    const refund = await signed("charge.refunded", { id: "ch_1", object: "charge", refunded: true, payment_intent: intent });
    expect(await (await deliver(refund.request())).json()).toMatchObject({ outcome: "refunded" });
    expect(await getLiveCard(ctx.db, card.slug)).toBeNull();
    expect((await orderOf(ctx.db, sessionId)).status).toBe("refunded");
    expect(await (await deliver(refund.request())).json()).toMatchObject({ outcome: "unchanged" });
  });

  test("a partial refund leaves the card live, and an unknown payment is not an error", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    const intent = gateway.pay(sessionId);
    await deliver((await signed("checkout.session.completed", completed(sessionId))).request());
    expect(await (await deliver((await signed("charge.refunded", { id: "ch_2", object: "charge", refunded: false, amount_refunded: 100, payment_intent: intent })).request())).json()).toMatchObject({ outcome: "partial_refund_ignored" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
    const unknown = await deliver((await signed("charge.refunded", { id: "ch_3", object: "charge", refunded: true, payment_intent: "pi_not_ours" })).request());
    expect(unknown.status).toBe(200);
  });

  test("an event type the app does not use is acknowledged", async () => {
    const { deliver } = setup();
    const res = await deliver((await signed("customer.created", { id: "cus_1", object: "customer" })).request());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "ignored_event" });
  });
});

describe("failure is visible to Stripe", () => {
  test("a handler error answers 500 and leaves the order pending, and the retry succeeds", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const event = await signed("checkout.session.completed", completed(sessionId));
    gateway.retrieveError = new Error("stripe is down");
    expect((await deliver(event.request())).status).toBe(500);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
    gateway.retrieveError = null;
    expect((await deliver(event.request())).status).toBe(200);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
  });

  test("a paid session whose order is not there yet answers 503, so Stripe retries", async () => {
    const { gateway, deliver } = setup();
    const session = await gateway.createSession({ orderId: crypto.randomUUID(), cardId: crypto.randomUUID(), email: "x@example.test", productName: "p", amountCents: 500, currency: "cad", successUrl: "", cancelUrl: "" });
    gateway.pay(session.id);
    expect((await deliver((await signed("checkout.session.completed", completed(session.id))).request())).status).toBe(503);
  });
});

describe("body size", () => {
  const big = (bytes: number) => "x".repeat(bytes);

  test("a body over 1 MB is refused with 413 before the signature is looked at", async () => {
    const { deliver } = setup();
    const res = await deliver(new Request("http://app.test/w", { method: "POST", headers: { "stripe-signature": "t=1,v1=x" }, body: big(1024 * 1024 + 1) }));
    expect(res.status).toBe(413);
  });

  test("a large but legitimate event under the cap is still verified and handled", async () => {
    const { gateway, deliver } = setup();
    const { sessionId } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    const event = await signed("checkout.session.completed", { ...completed(sessionId), padding: big(900 * 1024) });
    expect((await deliver(event.request())).status).toBe(200);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
  });
});

test("it logs one structured line per event, with the type, id, order and outcome, and nothing personal", async () => {
  const { gateway, deliver, lines } = setup();
  const { sessionId, orderId } = await buy(ctx.db, gateway);
  gateway.pay(sessionId);
  const event = await signed("checkout.session.completed", { ...completed(sessionId), metadata: { orderId }, customer_email: "private@example.test" });
  await deliver(event.request());
  const webhookLines = lines.filter((l) => l.evt === "stripe_webhook");
  expect(webhookLines).toEqual([{ evt: "stripe_webhook", type: "checkout.session.completed", id: event.id, orderId, outcome: "settled", cardId: expect.any(String) }]);
  expect(JSON.stringify(lines)).not.toContain("private@example.test");
  await deliver(new Request("http://app.test/w", { method: "POST", headers: { "stripe-signature": "bad" }, body: "{}" }));
  expect(lines.at(-1)).toEqual({ evt: "stripe_webhook", outcome: "bad_signature" });
});
