import { describe, expect, test } from "bun:test";
import { createDraft, listCards, saveSpec } from "@hbm/db";
import { startCheckout } from "../lib/checkout";
import { fulfill } from "../lib/fulfill";
import { FakeGateway, buy, demoSpec, makeUser, orderOf, useTestDb } from "./support";

const ctx = useTestDb();
const ORIGIN = "https://cards.example";
const silent = () => {};

async function draft(spec = demoSpec()) {
  const owner = await makeUser(ctx.db);
  const card = await createDraft(ctx.db, owner.id, spec);
  return { owner, card, input: { userId: owner.id, email: owner.email, cardId: card.id, origin: ORIGIN, country: null as string | null } };
}
const start = (gateway: FakeGateway, input: Parameters<typeof startCheckout>[1]) => startCheckout({ db: ctx.db, gateway, log: silent }, input);

describe("startCheckout", () => {
  test("creates a session priced by the server, and records a pending order for it", async () => {
    const gateway = new FakeGateway();
    const { card, owner, input } = await draft();
    const result = await start(gateway, { ...input, country: "CA" });

    const [request] = gateway.created;
    expect(result).toEqual({ kind: "redirect", url: `https://checkout.stripe.test/${[...gateway.sessions.keys()][0]}` });
    expect(request).toMatchObject({
      cardId: card.id,
      email: owner.email,
      amountCents: 800, // priceFor, not anything the buyer sent
      currency: "cad",
      productName: `Pixel card for ${demoSpec().recipient.name}`,
      successUrl: `${ORIGIN}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${ORIGIN}/design?card=${card.id}`,
    });
    const order = await orderOf(ctx.db, [...gateway.sessions.keys()][0]!);
    expect(order).toMatchObject({ id: request!.orderId, cardId: card.id, userId: owner.id, status: "pending", amountCents: 800, currency: "cad" });
  });

  test.each([
    ["US", "US"],
    ["a country we cannot tell", null],
    ["GB", "GB"],
  ])("a buyer in %s is charged 7 USD", async (_label, country) => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    await start(gateway, { ...input, country });
    expect(gateway.created[0]).toMatchObject({ amountCents: 700, currency: "usd" });
    expect(await orderOf(ctx.db, [...gateway.sessions.keys()][0]!)).toMatchObject({ status: "pending", amountCents: 700, currency: "usd" });
  });

  test("a card with no recipient name is named by its occasion", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft({ ...demoSpec(), recipient: { name: "", age: null } });
    await start(gateway, input);
    expect(gateway.created[0]!.productName).toMatch(/^Pixel card for \S/);
    expect(gateway.created[0]!.productName).not.toBe("Pixel card for ");
  });

  test("the price comes from the saved spec on the server, so a later edit is what is charged for", async () => {
    const gateway = new FakeGateway();
    const { owner, card, input } = await draft();
    await saveSpec(ctx.db, { cardId: card.id, ownerId: owner.id, spec: { ...demoSpec(), recipient: { name: "Renamed", age: 4 } }, now: new Date() });
    await start(gateway, input);
    expect(gateway.created[0]!.productName).toBe("Pixel card for Renamed");
  });

  test("another user's card, and a card that does not exist, are both not_found, and no session is made", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    const stranger = await makeUser(ctx.db);
    expect(await start(gateway, { ...input, userId: stranger.id, email: stranger.email })).toEqual({ kind: "not_found" });
    expect(await start(gateway, { ...input, cardId: crypto.randomUUID() })).toEqual({ kind: "not_found" });
    expect(gateway.created).toEqual([]);
  });

  test("a live card is refused with its slug, and no session is made", async () => {
    const gateway = new FakeGateway();
    const { sessionId, cardId, owner } = await buy(ctx.db, gateway);
    gateway.pay(sessionId);
    await fulfill({ db: ctx.db, gateway, log: silent }, sessionId);
    const card = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
    const before = gateway.created.length;
    expect(await start(gateway, { userId: owner.id, email: "a@example.test", cardId, origin: ORIGIN, country: null })).toEqual({ kind: "already_live", slug: card.slug });
    expect(gateway.created).toHaveLength(before);
  });

  test("a second checkout closes the first session, so only one can be paid", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    await start(gateway, input);
    await start(gateway, input);
    const [first, second] = [...gateway.sessions.values()];
    expect(first!.status).toBe("expired");
    expect(second!.status).toBe("open");
    const orders = (await listCards(ctx.db, input.userId))[0]!.orders.map((o) => o.status);
    expect(orders.sort()).toEqual(["expired", "pending"]);
  });

  test("an earlier session that was paid in the meantime makes the card live instead of opening a second one", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    await start(gateway, input);
    const [firstId] = [...gateway.sessions.keys()];
    gateway.pay(firstId!); // the buyer paid in another tab; no webhook yet
    const result = await start(gateway, input);
    expect(result.kind).toBe("already_live");
    expect(gateway.created).toHaveLength(1);
    expect((await orderOf(ctx.db, firstId!)).status).toBe("paid");
  });

  test("an earlier session that completed but is not paid yet blocks a new one", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    await start(gateway, input);
    const [firstId] = [...gateway.sessions.keys()];
    gateway.sessions.get(firstId!)!.status = "complete"; // a slow payment method, still clearing
    expect(await start(gateway, input)).toEqual({ kind: "payment_in_progress" });
    expect(gateway.created).toHaveLength(1);
  });

  test("when the order cannot be recorded the session is closed, so nobody can pay for it", async () => {
    const gateway = new FakeGateway();
    const { owner, card, input } = await draft();
    // Another card's order already uses the session id, so the insert fails with a unique violation.
    const other = await createDraft(ctx.db, owner.id, demoSpec());
    gateway.onCreate = async (id) => {
      await ctx.db.order.create({ data: { cardId: other.id, userId: owner.id, stripeSessionId: id, amountCents: 500, currency: "cad" } });
    };
    await expect(start(gateway, input)).rejects.toThrow();
    const [session] = [...gateway.sessions.values()];
    expect(session!.status).toBe("expired");
    expect(await ctx.db.order.count({ where: { cardId: card.id } })).toBe(0);
  });

  test("when the card vanishes before the order is written the session is closed too", async () => {
    const gateway = new FakeGateway();
    const { input } = await draft();
    gateway.onCreate = async () => void (await ctx.db.card.delete({ where: { id: input.cardId } }));
    expect(await start(gateway, input)).toEqual({ kind: "not_found" });
    expect([...gateway.sessions.values()][0]!.status).toBe("expired");
  });
});
