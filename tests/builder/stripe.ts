// Driving the fake Stripe (scripts/fake-stripe/) from a spec: its controls, and signed webhook events
// made with the real SDK's signing code, as Stripe would send them.
import type { APIRequestContext, APIResponse } from "@playwright/test";
import Stripe from "stripe";
import { E2E_WEBHOOK_SECRET } from "../../scripts/e2e-env";
import { expect } from "./helpers";

const FAKE = () => process.env.E2E_STRIPE_URL!;
const stripe = new Stripe("sk_test_unused_by_the_specs");

type FakeSession = { session: { id: string; status: string; payment_status: string; payment_intent: string | null; url: string }; params: Record<string, any> };

export async function fakeSession(request: APIRequestContext, id: string): Promise<FakeSession> {
  const res = await request.get(`${FAKE()}/__fake/session/${id}`);
  expect(res.ok()).toBe(true);
  return res.json();
}

/** The buyer pays at Stripe. `at` is the charge's unix time. */
export async function fakePay(request: APIRequestContext, id: string, at?: number): Promise<{ paymentIntentId: string; chargeId: string }> {
  const res = await request.post(`${FAKE()}/__fake/pay/${id}${at ? `?at=${at}` : ""}`);
  expect(res.ok()).toBe(true);
  return res.json();
}

export async function fakeRefund(request: APIRequestContext, paymentIntentId: string) {
  expect((await request.post(`${FAKE()}/__fake/refund/${paymentIntentId}`)).ok()).toBe(true);
}

/** The ids of the sessions made for a card. Specs run in parallel against one fake, so each looks only at its own card. */
export async function fakeSessionsFor(request: APIRequestContext, cardId: string): Promise<string[]> {
  return (await request.get(`${FAKE()}/__fake/sessions-for/${cardId}`)).json();
}

export type FakeRefunds = { executed: { id: string; payment_intent: string }[]; conflicts: number; replays: number };

/**
 * What the fake did with `POST /v1/refunds` for one payment intent: the refunds it executed, the same-key
 * requests it answered 409 `idempotency_key_in_use` because the first was still running, and the ones it replayed.
 */
export async function fakeRefundsFor(request: APIRequestContext, paymentIntentId: string): Promise<FakeRefunds> {
  return (await request.get(`${FAKE()}/__fake/refunds-for/${paymentIntentId}`)).json();
}

/** The emails the app sent to an address, oldest first. */
export async function fakeEmailsFor(request: APIRequestContext, address: string): Promise<{ subject: string; text: string }[]> {
  return (await request.get(`${FAKE()}/__fake/emails-for/${encodeURIComponent(address)}`)).json();
}

/** The session id in a Stripe-hosted page URL: `.../pay/cs_test_...`. */
export const sessionIdFromUrl = (url: string): string => new URL(url).pathname.split("/").pop()!;

export type WebhookOptions = { secret?: string; tamper?: boolean; unsigned?: boolean };

/** POST a signed event to the app. `object` is the event's `data.object`. */
export async function sendWebhook(request: APIRequestContext, type: string, object: Record<string, unknown>, options: WebhookOptions = {}): Promise<APIResponse> {
  const payload = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, object: "event", type, created: Math.floor(Date.now() / 1000), data: { object } });
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: options.secret ?? E2E_WEBHOOK_SECRET });
  return request.post("/api/stripe/webhook", {
    headers: { "content-type": "application/json", ...(options.unsigned ? {} : { "stripe-signature": signature }) },
    data: options.tamper ? `${payload} ` : payload, // one byte more than what was signed
  });
}

export const completedEvent = (sessionId: string) => ({ id: sessionId, object: "checkout.session", payment_status: "paid", status: "complete" });
