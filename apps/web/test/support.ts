// Shared by the payment tests: a fake `PaymentGateway`, and a card with a pending order behind it.
import { createDraft, createPendingOrder, type Db } from "@hbm/db";
import type { CheckoutRequest, PaymentGateway, SessionFacts } from "../lib/gateway";
import { demoSpec, makeUser } from "../../../packages/db/test/helpers";

export { demoSpec, makeUser, useTestDb, withOrderUpdateRace } from "../../../packages/db/test/helpers";

export const DAY = 86_400_000;

/** An in-memory payment processor. Tests change a session with `pay`, and read what the app asked for from the arrays. */
export class FakeGateway implements PaymentGateway {
  sessions = new Map<string, SessionFacts>();
  created: CheckoutRequest[] = [];
  refunds: { paymentIntentId: string; key: string }[] = [];
  expireCalls: string[] = [];
  retrieveError: Error | null = null;
  /** Runs inside `createSession`, after the session exists and before it returns. */
  onCreate: (id: string, request: CheckoutRequest) => Promise<void> | void = () => {};
  private n = 0;

  async createSession(request: CheckoutRequest) {
    const id = `cs_test_fake${++this.n}_${crypto.randomUUID().replaceAll("-", "")}`;
    this.sessions.set(id, { id, status: "open", paid: false, orderId: request.orderId, paymentIntentId: null, amountCents: request.amountCents, currency: request.currency, paidAt: new Date(), receiptUrl: null, fullyRefunded: false });
    this.created.push(request);
    await this.onCreate(id, request);
    return { id, url: `https://checkout.stripe.test/${id}` };
  }

  async retrieveSession(id: string) {
    if (this.retrieveError) throw this.retrieveError;
    const session = this.sessions.get(id);
    return session ? { ...session } : null;
  }

  async expireSession(id: string) {
    this.expireCalls.push(id);
    const session = this.sessions.get(id);
    if (!session) throw new Error(`no session ${id}`);
    if (session.status === "complete") return "complete" as const;
    session.status = "expired";
    return "expired" as const;
  }

  async refundPayment(paymentIntentId: string, key: string) {
    this.refunds.push({ paymentIntentId, key });
  }

  /** The buyer paid. `at` is when Stripe took the money. */
  pay(id: string, at: Date = new Date()) {
    const session = this.sessions.get(id)!;
    Object.assign(session, { status: "complete", paid: true, paymentIntentId: `pi_${crypto.randomUUID()}`, paidAt: at, receiptUrl: `https://pay.stripe.test/receipts/${id}` });
    return session.paymentIntentId!;
  }
}

/** A card with one pending order and its session in `gateway`. */
type TestDb = Parameters<typeof makeUser>[0];

export async function buy(db: TestDb, gateway: FakeGateway, card?: { id: string; ownerId: string }) {
  const owner = card ? { id: card.ownerId } : await makeUser(db);
  const cardId = card?.id ?? (await createDraft(db, owner.id, demoSpec())).id;
  const orderId = crypto.randomUUID();
  const session = await gateway.createSession({ orderId, cardId, email: "buyer@example.test", productName: "Pixel card", amountCents: 500, currency: "cad", successUrl: "", cancelUrl: "" });
  const created = await createPendingOrder(db, { id: orderId, cardId, userId: owner.id, stripeSessionId: session.id, amountCents: 500, currency: "cad" });
  if (!created.ok) throw new Error(`could not create the order: ${created.reason}`);
  return { owner, cardId, orderId, sessionId: session.id };
}

export const orderOf = (db: Db, stripeSessionId: string) => db.order.findUniqueOrThrow({ where: { stripeSessionId } });
