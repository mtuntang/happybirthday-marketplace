// The real Stripe SDK and the real gateway, talking over HTTP to the fake Stripe API. This is where
// the request parameters get checked: the fake refuses what the real API would refuse.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import Stripe from "stripe";
import { FAKE_SECRET_KEY, parseForm, startFakeStripe, type FakeStripe } from "../../../scripts/fake-stripe/server";
import type { CheckoutRequest } from "../lib/gateway";
import { createStripeClient, isSessionId, readStripeEnv, stripeGateway } from "../lib/stripe";

let fake: FakeStripe;
beforeAll(() => void (fake = startFakeStripe()));
afterAll(() => fake.stop());

const control = async (path: string, method = "POST") => (await fetch(`${fake.url}/__fake/${path}`, { method })).json() as Promise<any>;
const gateway = () => stripeGateway(createStripeClient(FAKE_SECRET_KEY, fake.url));
const request = (overrides: Partial<CheckoutRequest> = {}): CheckoutRequest => ({
  orderId: crypto.randomUUID(),
  cardId: crypto.randomUUID(),
  email: "buyer@example.test",
  productName: "Pixel card for Maya",
  amountCents: 500,
  currency: "cad",
  successUrl: "https://cards.example/checkout/success?session_id={CHECKOUT_SESSION_ID}",
  cancelUrl: "https://cards.example/design?card=x",
  ...overrides,
});

describe("createSession", () => {
  test("sends the parameters the brief lists, in a form the API accepts", async () => {
    const req = request();
    const { id, url } = await gateway().createSession(req);
    expect(url).toBe(`${fake.url}/pay/${id}`);
    const { params } = await control(`session/${id}`, "GET");
    expect(params).toMatchObject({
      mode: "payment",
      line_items: [{ quantity: "1", price_data: { currency: "cad", unit_amount: "500", product_data: { name: "Pixel card for Maya" } } }],
      customer_email: "buyer@example.test",
      client_reference_id: req.orderId,
      metadata: { orderId: req.orderId, cardId: req.cardId },
      success_url: req.successUrl,
      cancel_url: req.cancelUrl,
    });
    expect(params.custom_text.submit.message).toContain("7 days");
    const lifetime = Number(params.expires_at) - Date.now() / 1000;
    expect(lifetime).toBeGreaterThan(30 * 60); // Stripe's minimum is 30 minutes
    expect(lifetime).toBeLessThan(35 * 60);
  });

  test("the fake is strict: a wrong key, an unknown parameter, a bad currency and a missing placeholder are refused", async () => {
    const wrongKey = createStripeClient("sk_test_not_the_key", fake.url);
    await expect(stripeGateway(wrongKey).createSession(request())).rejects.toThrow(/Invalid API Key/);
    await expect(gateway().createSession(request({ currency: "usd" }))).rejects.toThrow(/currency/);
    await expect(gateway().createSession(request({ successUrl: "https://cards.example/ok" }))).rejects.toThrow(/CHECKOUT_SESSION_ID/);
    const raw = createStripeClient(FAKE_SECRET_KEY, fake.url);
    await expect(raw.checkout.sessions.create({ mode: "payment", bogus_param: "1" } as never)).rejects.toThrow(/unknown parameter: bogus_param/);
  });

  test("an expiry under 30 minutes is refused, which is why the gateway asks for 31", async () => {
    const raw = createStripeClient(FAKE_SECRET_KEY, fake.url);
    const req = request();
    await expect(
      raw.checkout.sessions.create({
        mode: "payment",
        line_items: [{ quantity: 1, price_data: { currency: "cad", unit_amount: 500, product_data: { name: "x" } } }],
        customer_email: "a@example.test",
        client_reference_id: req.orderId,
        metadata: { orderId: req.orderId, cardId: req.cardId },
        success_url: req.successUrl,
        cancel_url: req.cancelUrl,
        expires_at: Math.floor(Date.now() / 1000) + 29 * 60,
        custom_text: { submit: { message: "m" } },
      }),
    ).rejects.toThrow(/at least 30 minutes/);
  });
});

describe("retrieveSession", () => {
  test("an open session is unpaid", async () => {
    const req = request();
    const { id } = await gateway().createSession(req);
    expect(await gateway().retrieveSession(id)).toEqual({ id, status: "open", paid: false, orderId: req.orderId, paymentIntentId: null, paidAt: expect.any(Date), receiptUrl: null, fullyRefunded: false });
  });

  test("a paid session carries the payment intent, the receipt and the charge's own time", async () => {
    const { id } = await gateway().createSession(request());
    const at = Math.floor(Date.now() / 1000) - 5 * 86_400;
    const { paymentIntentId, chargeId } = await control(`pay/${id}?at=${at}`);
    const facts = await gateway().retrieveSession(id);
    expect(facts).toMatchObject({ status: "complete", paid: true, paymentIntentId, receiptUrl: `https://pay.stripe.test/receipts/${chargeId}`, fullyRefunded: false });
    expect(facts!.paidAt).toEqual(new Date(at * 1000));
  });

  test("after a refund the facts say so", async () => {
    const { id } = await gateway().createSession(request());
    const { paymentIntentId } = await control(`pay/${id}`);
    await control(`refund/${paymentIntentId}`);
    expect((await gateway().retrieveSession(id))!.fullyRefunded).toBe(true);
  });

  test("an unknown session is null, and a malformed id never reaches Stripe", async () => {
    expect(await gateway().retrieveSession("cs_test_missing")).toBeNull();
    const before = (await (await fetch(`${fake.url}/__fake/requests`)).json()).length;
    expect(await gateway().retrieveSession("../../v1/refunds")).toBeNull();
    expect((await (await fetch(`${fake.url}/__fake/requests`)).json()).length).toBe(before);
  });
});

describe("expireSession", () => {
  test("closes an open session, is happy with one already closed, and reports a paid one", async () => {
    const open = await gateway().createSession(request());
    expect(await gateway().expireSession(open.id)).toBe("expired");
    expect(await gateway().expireSession(open.id)).toBe("expired"); // Stripe refuses the second; the end state is what we wanted
    expect((await gateway().retrieveSession(open.id))!.status).toBe("expired");

    const paid = await gateway().createSession(request());
    await control(`pay/${paid.id}`);
    expect(await gateway().expireSession(paid.id)).toBe("complete");
  });

  test("a session Stripe has never heard of is an error, not a success", async () => {
    await expect(gateway().expireSession("cs_test_never")).rejects.toThrow();
  });
});

describe("refundPayment", () => {
  test("refunds once; the same key again returns the same refund; a new key after it is already refunded is fine", async () => {
    const { id } = await gateway().createSession(request());
    const { paymentIntentId } = await control(`pay/${id}`);
    await gateway().refundPayment(paymentIntentId, "k1");
    await gateway().refundPayment(paymentIntentId, "k1");
    await gateway().refundPayment(paymentIntentId, "k2-a-day-later");
    expect((await gateway().retrieveSession(id))!.fullyRefunded).toBe(true);
  });

  test("an unknown payment intent is an error", async () => {
    await expect(gateway().refundPayment("pi_unknown", "k")).rejects.toThrow(/No such payment_intent/);
  });
});

describe("configuration", () => {
  test("STRIPE_API_BASE points the SDK at the fake, and nothing else is needed", () => {
    expect(readStripeEnv({ STRIPE_SECRET_KEY: " sk_x ", STRIPE_WEBHOOK_SECRET: "", STRIPE_API_BASE: "http://127.0.0.1:1" })).toEqual({ secretKey: "sk_x", webhookSecret: undefined, apiBase: "http://127.0.0.1:1" });
    expect(readStripeEnv({})).toEqual({ secretKey: undefined, webhookSecret: undefined, apiBase: undefined });
  });

  test("session ids are checked before they go into a URL", () => {
    expect(isSessionId("cs_test_a1B2c3")).toBe(true);
    for (const bad of ["", "cs_", "pi_123", "cs_test/../x", "cs_test_a b", "cs_test_a?x=1"]) expect(isSessionId(bad)).toBe(false);
  });

  test("the SDK is a real Stripe client", () => {
    expect(createStripeClient("sk_test_x")).toBeInstanceOf(Stripe);
  });
});

describe("parseForm (the fake's reading of Stripe's form encoding)", () => {
  test("nests brackets and numbers array slots", () => {
    expect(parseForm("a=1&b[c]=2&d[0][e]=3&d[1][e]=4&expand[0]=x.y")).toEqual({ a: "1", b: { c: "2" }, d: [{ e: "3" }, { e: "4" }], expand: ["x.y"] });
  });
});
