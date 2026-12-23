// The two jobs that run on a schedule: the photo cleanup, against the real bucket, and the payment check, against the fake Stripe.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createDraft, createPendingOrder, getOwnedCard, markOrderExpired, markOrderPaid, takeTurn } from "@hbm/db";
import { CardSpec, assetPath, cardPrefix, newAssetKey, type AssetKey } from "@hbm/spec";
import { createStorage, storageConfigFromEnv } from "@hbm/storage";
import { ensureBucket } from "../../../packages/storage/test/bucket";
import { FAKE_SECRET_KEY, startFakeStripe, type FakeStripe } from "../../../scripts/fake-stripe/server";
import { auditPayments } from "../lib/audit";
import { cleanUp } from "../lib/cleanup";
import { fulfill } from "../lib/fulfill";
import { createStripeClient, listSessions, stripeGateway } from "../lib/stripe";
import { DAY, demoSpec, makeUser, useTestDb } from "./support";

const ctx = useTestDb();
const quiet = () => {};

describe("the photo cleanup", () => {
  const config = storageConfigFromEnv({ S3_ENDPOINT: "http://localhost:9000", S3_REGION: "us-east-1", S3_BUCKET: "hbm-assets", S3_ACCESS_KEY_ID: "hbmdev", S3_SECRET_ACCESS_KEY: "hbmdev-not-a-secret", ...process.env });
  const storage = createStorage(config);
  const made: string[] = [];
  beforeAll(() => ensureBucket(config));
  afterAll(async () => void (await Promise.all(made.map((id) => storage.deleteAssets(cardPrefix(id))))));

  /** A card showing one photo, with a second one uploaded and never saved, last touched `days` ago. */
  async function card(days: number, order?: "pending" | "paid" | "expired" | "refunded") {
    const owner = await makeUser(ctx.db);
    const { id } = await createDraft(ctx.db, owner.id, demoSpec());
    made.push(id);
    const keys = [newAssetKey(id, "image/png"), newAssetKey(id, "image/png")] as const;
    for (const key of keys) {
      const url = await storage.presignUpload(key, { contentType: "image/png", contentLength: 3 });
      expect((await fetch(url, { method: "PUT", headers: { "content-type": "image/png" }, body: "png" })).ok).toBe(true);
    }
    const at = new Date(Date.now() - days * DAY);
    if (order) {
      const stripeSessionId = `cs_test_${crypto.randomUUID()}`;
      await createPendingOrder(ctx.db, { cardId: id, userId: owner.id, stripeSessionId, amountCents: 800, currency: "cad" });
      if (order === "expired") await markOrderExpired(ctx.db, stripeSessionId);
      if (order === "paid" || order === "refunded") await markOrderPaid(ctx.db, { stripeSessionId, paidAt: at, receiptUrl: null });
      await ctx.db.order.update({ where: { stripeSessionId }, data: { createdAt: at, ...(order === "refunded" && { status: "refunded" as const }) } });
    }
    const spec = CardSpec.parse({ ...demoSpec(), reward: { kind: "collage", items: [{ src: assetPath(keys[0]), alt: "" }] } });
    await ctx.db.card.update({ where: { id }, data: { spec, uploadedKb: 2, updatedAt: at } });
    return { id, owner: owner.id, keys };
  }
  const left = async (keys: readonly AssetKey[]) => (await Promise.all(keys.map((k) => storage.headAsset(k)))).filter(Boolean).length;
  const rewardOf = async (c: { id: string; owner: string }) => (await getOwnedCard(ctx.db, c.owner, c.id))!.spec.reward.kind;

  test("takes only unpaid cards untouched for 90 days, leaves them readable, and frees their allowance", async () => {
    const [old, oldExpired] = [await card(91), await card(91, "expired")];
    const kept = [await card(89), await card(400, "paid"), await card(400, "refunded"), await card(400, "pending")];
    await takeTurn(ctx.db, "old", { max: 1, seconds: 60 }, new Date(Date.now() - 2 * DAY));
    const deps = { db: ctx.db, storage, now: new Date(), log: quiet };

    expect(await cleanUp(deps, { dryRun: true })).toEqual({ cards: 2, kb: 4, failed: 0 });
    expect(await left(old.keys)).toBe(2); // a dry run deletes nothing

    expect(await cleanUp(deps, { dryRun: false })).toEqual({ cards: 2, kb: 4, failed: 0 });
    for (const c of [old, oldExpired]) expect([await left(c.keys), await rewardOf(c)]).toEqual([0, "letter"]);
    for (const c of kept) expect([await left(c.keys), await rewardOf(c)]).toEqual([2, "collage"]);
    expect((await ctx.db.card.findUniqueOrThrow({ where: { id: old.id } })).uploadedKb).toBe(0);
    expect(await ctx.db.throttle.count({ where: { key: "old" } })).toBe(0);
    expect(await cleanUp(deps, { dryRun: false })).toEqual({ cards: 0, kb: 0, failed: 0 });
  }, 30_000);

  test("a bucket that fails half-way leaves a readable card, and the next run finishes", async () => {
    const c = await card(91);
    const broken = { listAssets: storage.listAssets, deleteAssets: async () => Promise.reject(new Error("bucket down")) };
    expect(await cleanUp({ db: ctx.db, storage: broken, now: new Date(), log: quiet }, { dryRun: false })).toEqual({ cards: 0, kb: 0, failed: 1 });
    expect(await rewardOf(c)).toBe("letter");
    expect(await cleanUp({ db: ctx.db, storage, now: new Date(), log: quiet }, { dryRun: false })).toMatchObject({ cards: 1, failed: 0 });
    expect(await left(c.keys)).toBe(0);
  }, 30_000);
});

describe("the payment check", () => {
  let fake: FakeStripe;
  beforeAll(() => void (fake = startFakeStripe()));
  afterAll(() => fake.stop());
  const control = async (path: string) => (await fetch(`${fake.url}/__fake/${path}`, { method: "POST" })).json() as Promise<{ paymentIntentId: string }>;

  test("is silent when both sides agree, and names each kind of mismatch", async () => {
    const stripe = createStripeClient(FAKE_SECRET_KEY, fake.url);
    const gateway = stripeGateway(stripe);
    const now = new Date();
    const early = Math.floor((now.getTime() - DAY) / 1000); // paid a day ago, so its webhook is long overdue
    const buy = async () => {
      const owner = await makeUser(ctx.db);
      const { id: cardId } = await createDraft(ctx.db, owner.id, demoSpec());
      const orderId = crypto.randomUUID();
      const { id } = await gateway.createSession({ orderId, cardId, email: "b@example.test", productName: "Card", amountCents: 800, currency: "cad", successUrl: "https://x.test/?s={CHECKOUT_SESSION_ID}", cancelUrl: "https://x.test/" });
      await createPendingOrder(ctx.db, { id: orderId, cardId, userId: owner.id, stripeSessionId: id, amountCents: 800, currency: "cad" });
      return id;
    };
    const paid = async (settle: boolean) => {
      const id = await buy();
      const { paymentIntentId } = await control(`pay/${id}?at=${early}`);
      if (settle) await fulfill({ db: ctx.db, gateway, log: quiet }, id);
      return { id, intent: paymentIntentId };
    };
    const order = (id: string, data: object) => ctx.db.order.update({ where: { stripeSessionId: id }, data });
    const since = new Date(now.getTime() - 3 * DAY);
    const audit = () => auditPayments(ctx.db, listSessions(stripe, since), since, now);

    // Agreement: 105 sessions, so the list has a second page, plus a refund and a lost dispute that were both recorded.
    for (let i = 0; i < 103; i++) await buy();
    const [refunded, disputed] = [await paid(true), await paid(true)];
    await control(`refund/${refunded.intent}`);
    await control(`dispute/${disputed.intent}`);
    for (const { id } of [refunded, disputed]) await order(id, { status: "refunded" });
    expect(await audit()).toEqual({ checked: 105, mismatches: [] });

    const unsettled = (await paid(false)).id;
    const unpaid = await buy();
    await order(unpaid, { status: "paid", paidAt: now, editableUntil: now });
    const live = await paid(true);
    await control(`refund/${live.intent}`);
    const cheap = (await paid(true)).id;
    await order(cheap, { amountCents: 900 });
    const kept = (await paid(true)).id;
    await order(kept, { status: "refunded" });
    const lost = (await paid(false)).id;
    await ctx.db.order.delete({ where: { stripeSessionId: lost } });
    const invented = await paid(true);
    await order(invented.id, { stripeSessionId: "cs_test_invented", createdAt: new Date(now.getTime() - DAY) });

    const { mismatches } = await audit();
    expect(Object.fromEntries(mismatches.map((m) => [m.sessionId, m.problem]))).toEqual({
      [unsettled]: "paid_but_not_settled",
      [unpaid]: "live_but_unpaid",
      [live.id]: "live_but_refunded",
      [cheap]: "live_at_wrong_amount",
      [kept]: "taken_down_but_money_kept",
      [lost]: "paid_without_order",
      [invented.id]: "paid_without_order",
      cs_test_invented: "live_but_unknown_to_stripe",
    });
  }, 60_000);
});
