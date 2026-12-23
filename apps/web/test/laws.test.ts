// The laws the app must keep in every state it can reach, each pinned at the exact moment it used to break.
// The ids (M1, S4...) are the ones in docs/architecture.md, "Laws".
import { describe, expect, test } from "bun:test";
import { createDraft, getLiveCard, listCards, saveSpec } from "@hbm/db";
import { CardSpec, type AssetKey } from "@hbm/spec";
import { fulfill } from "../lib/fulfill";
import { checkSpecAssets, discardAsset, issueUpload, type AssetStorage } from "../lib/uploads";
import { processWebhook } from "../lib/webhook";
import Stripe from "stripe";
import { DAY, FakeGateway, buy, demoSpec, makeUser, orderOf, useTestDb } from "./support";

const ctx = useTestDb();
const SECRET = "whsec_unit_test_secret";
const quiet = () => {};

const slugOf = async (cardId: string) => (await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } })).slug;
const isLive = async (cardId: string) => (await getLiveCard(ctx.db, await slugOf(cardId))) !== null;

/** A signed Stripe event, delivered to the webhook. */
async function deliver(gateway: FakeGateway, type: string, object: Record<string, unknown>) {
  const payload = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, object: "event", type, created: Math.floor(Date.now() / 1000), data: { object } });
  const header = await new Stripe("sk_test_unused").webhooks.generateTestHeaderStringAsync({ payload, secret: SECRET });
  return processWebhook(new Request("http://app.test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header }, body: payload }), { db: ctx.db, gateway, webhookSecret: SECRET, log: quiet });
}

describe("M1: a payment ends as a live card or a full refund", () => {
  test("money that lands on an expired order is given back", async () => {
    const gateway = new FakeGateway();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    await ctx.db.order.update({ where: { stripeSessionId: sessionId }, data: { status: "expired" } });
    const intent = gateway.pay(sessionId);
    await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId);
    expect(gateway.refunds.map((r) => r.paymentIntentId)).toEqual([intent]);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("refunded");
    expect(await isLive(cardId)).toBe(false);
  });
});

describe("M3: the amount paid is the amount of the order", () => {
  test.each([[1, "cad"], [500, "usd"]])("%d %s for a 500 cad order buys nothing and is given back", async (amountCents, currency) => {
    const gateway = new FakeGateway();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    const intent = gateway.pay(sessionId);
    Object.assign(gateway.sessions.get(sessionId)!, { amountCents, currency });
    await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId);
    expect(await isLive(cardId)).toBe(false);
    expect(gateway.refunds.map((r) => r.paymentIntentId)).toEqual([intent]);
  });
});

describe("M5: a full refund takes the card down", () => {
  test("even one that lands after Stripe was asked and before the order was marked paid", async () => {
    const gateway = new FakeGateway();
    const { sessionId, cardId } = await buy(ctx.db, gateway);
    const intent = gateway.pay(sessionId);
    const ask = gateway.retrieveSession.bind(gateway);
    let first = true;
    gateway.retrieveSession = async (id) => {
      const facts = await ask(id);
      if (first) {
        first = false;
        gateway.sessions.get(id)!.fullyRefunded = true; // refunded at Stripe, and its event finds no paid order
        await deliver(gateway, "charge.refunded", { object: "charge", refunded: true, payment_intent: intent });
      }
      return facts;
    };
    await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId);
    expect(await isLive(cardId)).toBe(false);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("refunded");
  });
});

/** A bucket in memory that remembers how long each upload URL lasts. */
function bucket() {
  const objects = new Set<string>();
  const lifetimes: (number | undefined)[] = [];
  const storage: AssetStorage = {
    presignUpload: async (key, { expiresIn }) => (lifetimes.push(expiresIn), `http://bucket.test/${key}`),
    presignRead: async (key) => `http://bucket.test/${key}`,
    headAsset: async (key) => (objects.has(key) ? { bytes: 1, contentType: "image/png" } : null),
    deleteAsset: async (key) => void objects.delete(key),
  };
  return { storage, objects, lifetimes };
}
const withPhotos = (...keys: AssetKey[]) => CardSpec.parse({ ...demoSpec(), reward: { kind: "collage", items: keys.map((k) => ({ src: `/assets/${k}`, alt: "" })) } });

describe("S2: a paid card is frozen when its window ends", () => {
  test("an upload URL issued a minute before the end dies with the window", async () => {
    const { storage, lifetimes } = bucket();
    const gateway = new FakeGateway();
    const { sessionId, cardId, owner } = await buy(ctx.db, gateway);
    const paidAt = new Date("2026-12-01T12:00:00.000Z");
    gateway.pay(sessionId, paidAt);
    await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId);
    const now = new Date(paidAt.getTime() + 7 * DAY - 60_000);
    expect((await issueUpload({ db: ctx.db, storage, now }, owner.id, cardId, { contentType: "image/png", bytes: 10 })).ok).toBe(true);
    expect(lifetimes[0]).toBeLessThanOrEqual(60);
  });
});

describe("S3: one unreadable card harms nothing but itself", () => {
  test("the owner's other cards are still listed", async () => {
    const owner = await makeUser(ctx.db);
    const good = await createDraft(ctx.db, owner.id, demoSpec());
    const bad = await createDraft(ctx.db, owner.id, demoSpec());
    await ctx.db.card.update({ where: { id: bad.id }, data: { spec: { v: 99 } } });
    const cards = await listCards(ctx.db, owner.id);
    expect(cards.map((c) => c.id).sort()).toEqual([good.id, bad.id].sort());
    expect(cards.find((c) => c.id === good.id)!.spec).not.toBeNull();
  });
});

describe("S4: a saved card never points at a missing photo", () => {
  test("a photo deleted in one tab, between the check and the write of a save in another, is not saved", async () => {
    const { storage, objects } = bucket();
    const owner = await makeUser(ctx.db);
    const { id } = await createDraft(ctx.db, owner.id, demoSpec());
    const deps = { db: ctx.db, storage, now: new Date() };
    const issued = await issueUpload(deps, owner.id, id, { contentType: "image/png", bytes: 10 });
    if (!issued.ok) throw new Error("upload refused");
    const { key } = issued.upload;
    objects.add(key);

    const spec = withPhotos(key);
    expect(await checkSpecAssets(deps, owner.id, id, spec)).toBeNull(); // the save looked: the photo is there
    const discarded = await discardAsset(deps, owner.id, id, key.split("/")[2]!); // the other tab deletes it
    const saved = await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec, now: new Date() });
    expect({ discarded: discarded.ok, saved: saved.ok }).toEqual({ discarded: true, saved: false });
  });
});
