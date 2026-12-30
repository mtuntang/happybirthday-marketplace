// Deleting a draft: what goes, what must stay, and the moments that could break it (a payment, a checkout, an upload, a second delete).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createDraft, createPendingOrder, deleteDraftCard, markOrderExpired, markOrderPaid, markOrderRefunded, saveSpec } from "@hbm/db";
import { CardSpec, assetPath, cardPrefix, newAssetKey, type AssetKey } from "@hbm/spec";
import { createStorage, storageConfigFromEnv } from "@hbm/storage";
import { ensureBucket } from "../../../packages/storage/test/bucket";
import { deleteDraft, type DeleteCardDeps } from "../lib/delete-card";
import { fulfill } from "../lib/fulfill";
import { ORPHAN_MIN_AGE_MS, sweepOrphanFiles } from "../lib/orphans";
import { issueUpload } from "../lib/uploads";
import { FakeGateway, buy, demoSpec, makeUser, orderOf, useTestDb } from "./support";

const ctx = useTestDb();
const quiet = () => {};
const config = storageConfigFromEnv({ S3_ENDPOINT: "http://localhost:9000", S3_REGION: "us-east-1", S3_BUCKET: "hbm-assets", S3_ACCESS_KEY_ID: "hbmdev", S3_SECRET_ACCESS_KEY: "hbmdev-not-a-secret", ...process.env });
const storage = createStorage(config);
const made: string[] = [];
beforeAll(() => ensureBucket(config));
afterAll(async () => void (await Promise.all(made.map((id) => storage.deleteAssets(cardPrefix(id))))));

const put = async (key: AssetKey, url?: string) => {
  const target = url ?? (await storage.presignUpload(key, { contentType: "image/png", contentLength: 3 }));
  return fetch(target, { method: "PUT", headers: { "content-type": "image/png" }, body: "png" });
};
const there = async (...keys: AssetKey[]) => (await Promise.all(keys.map((k) => storage.headAsset(k)))).filter(Boolean).length;

/** A draft showing one photo, with a second file in the bucket that the card does not show. */
async function draftWithFiles(owner?: { id: string }) {
  const user = owner ?? (await makeUser(ctx.db));
  const { id } = await createDraft(ctx.db, user.id, demoSpec());
  made.push(id);
  const keys = [newAssetKey(id, "image/png"), newAssetKey(id, "image/png")] as const;
  for (const key of keys) expect((await put(key)).ok).toBe(true);
  await ctx.db.card.update({ where: { id }, data: { spec: CardSpec.parse({ ...demoSpec(), reward: { kind: "collage", items: [{ src: assetPath(keys[0]), alt: "" }] } }), uploadedKb: 2 } });
  return { user, id, keys };
}

const deps = (gateway: FakeGateway | null = new FakeGateway(), over: Partial<DeleteCardDeps> = {}): DeleteCardDeps => ({ db: ctx.db, gateway, storage, log: quiet, ...over });
const exists = async (id: string) => (await ctx.db.card.count({ where: { id } })) === 1;

describe("deleting a draft", () => {
  test("takes the card, its expired orders and every file of it, and nothing of another card", async () => {
    const mine = await draftWithFiles();
    const other = await draftWithFiles(mine.user);
    const gateway = new FakeGateway();
    for (let i = 0; i < 2; i++) {
      const o = await buy(ctx.db, gateway, { id: mine.id, ownerId: mine.user.id });
      await markOrderExpired(ctx.db, o.sessionId);
    }
    expect(await ctx.db.order.count({ where: { cardId: mine.id } })).toBe(2);

    expect(await deleteDraft(deps(gateway), { userId: mine.user.id, cardId: mine.id })).toEqual({ kind: "deleted" });
    expect(await exists(mine.id)).toBe(false);
    expect(await ctx.db.order.count({ where: { cardId: mine.id } })).toBe(0);
    expect(await there(...mine.keys)).toBe(0);
    expect(await exists(other.id)).toBe(true); // the same buyer's other card is whole
    expect(await there(...other.keys)).toBe(2);
    expect(gateway.expireCalls).toEqual([]); // nothing was open
  }, 30_000);

  test("asking twice is harmless: the second answer is the one for an unknown card", async () => {
    const { user, id } = await draftWithFiles();
    expect(await deleteDraft(deps(), { userId: user.id, cardId: id })).toEqual({ kind: "deleted" });
    expect(await deleteDraft(deps(), { userId: user.id, cardId: id })).toEqual({ kind: "not_found" });
    expect(await deleteDraft(deps(), { userId: user.id, cardId: crypto.randomUUID() })).toEqual({ kind: "not_found" });
  });

  test("two deletes at the same moment: one deletes, the other finds nothing, and no error escapes", async () => {
    for (let round = 0; round < 6; round++) {
      const { user, id, keys } = await draftWithFiles();
      const answers = await Promise.all([deleteDraft(deps(), { userId: user.id, cardId: id }), deleteDraft(deps(), { userId: user.id, cardId: id }), deleteDraft(deps(), { userId: user.id, cardId: id })]);
      expect(answers.map((a) => a.kind).sort()).toEqual(["deleted", "not_found", "not_found"]);
      expect(await there(...keys)).toBe(0);
    }
  }, 60_000);

  test("someone else's card is not found, and nothing of it changes", async () => {
    const { id, keys } = await draftWithFiles();
    const stranger = await makeUser(ctx.db);
    expect(await deleteDraft(deps(), { userId: stranger.id, cardId: id })).toEqual({ kind: "not_found" });
    expect(await exists(id)).toBe(true);
    expect(await there(...keys)).toBe(2);
  });

  test("a card with a paid order stays, with its files and its order", async () => {
    const { user, id, keys } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    gateway.pay(sessionId);
    expect((await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId)).kind).toBe("settled");
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "has_payment", reason: "paid" });
    expect(await exists(id)).toBe(true);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
    expect(await there(...keys)).toBe(2);
  });

  test("a refunded card stays too: the payment is on record", async () => {
    const { user, id, keys } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    gateway.pay(sessionId);
    await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId);
    await markOrderRefunded(ctx.db, sessionId);
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "has_payment", reason: "refunded" });
    expect(await exists(id)).toBe(true);
    expect(await there(...keys)).toBe(2);
    // The same for a payment that was refunded because it came too late: that order has no paid date, and is on record all the same.
    const late = await draftWithFiles();
    const g2 = new FakeGateway();
    const o = await buy(ctx.db, g2, { id: late.id, ownerId: late.user.id });
    await markOrderExpired(ctx.db, o.sessionId);
    g2.pay(o.sessionId);
    expect((await fulfill({ db: ctx.db, gateway: g2, log: quiet }, o.sessionId)).kind).toBe("rejected_refunded");
    expect(await deleteDraft(deps(g2), { userId: late.user.id, cardId: late.id })).toEqual({ kind: "has_payment", reason: "refunded" });
  }, 30_000);

  test("an open checkout is closed at Stripe first, then the card goes with its order", async () => {
    const { user, id } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "deleted" });
    expect(gateway.expireCalls).toEqual([sessionId]);
    expect(gateway.sessions.get(sessionId)!.status).toBe("expired");
    expect(await ctx.db.order.count({ where: { stripeSessionId: sessionId } })).toBe(0);
  });

  test("a checkout that was paid at Stripe, with its webhook still on the way, makes the card paid and keeps it", async () => {
    const { user, id, keys } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    gateway.pay(sessionId); // Stripe has the money; our order still says pending
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "has_payment", reason: "paid" });
    expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
    expect(await exists(id)).toBe(true);
    expect(await there(...keys)).toBe(2);
  });

  test("a payment that is still clearing (complete, not paid) keeps the card and says so", async () => {
    const { user, id } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    gateway.sessions.get(sessionId)!.status = "complete"; // a slow method: complete, not paid
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "payment_in_progress" });
    expect(await exists(id)).toBe(true);
  });

  test("with no way to reach Stripe, an open checkout keeps the card, and a card with none is deleted all the same", async () => {
    const withOrder = await draftWithFiles();
    await buy(ctx.db, new FakeGateway(), { id: withOrder.id, ownerId: withOrder.user.id });
    expect(await deleteDraft(deps(null), { userId: withOrder.user.id, cardId: withOrder.id })).toEqual({ kind: "payments_unavailable" });
    expect(await exists(withOrder.id)).toBe(true);
    const plain = await draftWithFiles();
    expect(await deleteDraft(deps(null), { userId: plain.user.id, cardId: plain.id })).toEqual({ kind: "deleted" });
  });

  test("Stripe failing to answer changes nothing: the card, its order and its files stay", async () => {
    const { user, id, keys } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    gateway.expireSession = async () => Promise.reject(new Error("stripe down"));
    await expect(deleteDraft(deps(gateway), { userId: user.id, cardId: id })).rejects.toThrow("stripe down");
    expect(await exists(id)).toBe(true);
    expect((await orderOf(ctx.db, sessionId)).status).toBe("pending");
    expect(await there(...keys)).toBe(2);
  });

  test("a bucket that fails undoes the delete, and the next try finishes it", async () => {
    const { user, id, keys } = await draftWithFiles();
    const gateway = new FakeGateway();
    const o = await buy(ctx.db, gateway, { id, ownerId: user.id });
    await markOrderExpired(ctx.db, o.sessionId);
    const broken = { deleteAssets: async () => Promise.reject(new Error("bucket down")) };
    await expect(deleteDraft(deps(gateway, { storage: broken }), { userId: user.id, cardId: id })).rejects.toThrow("bucket down");
    expect(await exists(id)).toBe(true);
    expect(await ctx.db.order.count({ where: { cardId: id } })).toBe(1); // the expired order is back too
    expect(await deleteDraft(deps(gateway), { userId: user.id, cardId: id })).toEqual({ kind: "deleted" });
    expect(await there(...keys)).toBe(0);
  });

  test("a card this version cannot read can be deleted: nothing here reads its spec", async () => {
    const { user, id, keys } = await draftWithFiles();
    await ctx.db.card.update({ where: { id }, data: { spec: { v: 99 } } });
    expect(await deleteDraft(deps(), { userId: user.id, cardId: id })).toEqual({ kind: "deleted" });
    expect(await there(...keys)).toBe(0);
  });

  test("a save, an upload request and a checkout that come after it find no card", async () => {
    const { user, id } = await draftWithFiles();
    await deleteDraft(deps(), { userId: user.id, cardId: id });
    expect(await saveSpec(ctx.db, { cardId: id, ownerId: user.id, spec: demoSpec(), now: new Date() })).toEqual({ ok: false, reason: "not_found" });
    const upload = await issueUpload({ db: ctx.db, storage, now: new Date() }, user.id, id, { contentType: "image/png", bytes: 3 });
    expect(upload).toEqual({ ok: false, failure: { kind: "not_found" } });
    expect(await createPendingOrder(ctx.db, { cardId: id, userId: user.id, stripeSessionId: "cs_after", amountCents: 800, currency: "cad" })).toEqual({ ok: false, reason: "not_owner" });
  });
});

describe("a payment or a checkout at the same moment as the delete", () => {
  test("a checkout that starts while the card is deleted ends in a card or in no card, never a stray order or a crash", async () => {
    const seen = { kept: 0, gone: 0 };
    for (let round = 0; round < 25; round++) {
      const { user, id } = await draftWithFiles();
      const gateway = new FakeGateway();
      const session = await gateway.createSession({ orderId: crypto.randomUUID(), cardId: id, email: "buyer@example.test", productName: "Pixel card", amountCents: 800, currency: "cad", successUrl: "", cancelUrl: "" });
      const [del] = await Promise.all([
        deleteDraft(deps(gateway), { userId: user.id, cardId: id }),
        (async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 15));
          return createPendingOrder(ctx.db, { cardId: id, userId: user.id, stripeSessionId: session.id, amountCents: 800, currency: "cad" });
        })(),
      ]);
      expect(["deleted", "payment_in_progress"]).toContain(del.kind);
      if (del.kind === "deleted") {
        seen.gone++;
        expect(await exists(id)).toBe(false);
        expect(await ctx.db.order.count({ where: { stripeSessionId: session.id } })).toBe(0); // no order points at a card that is gone
      } else {
        seen.kept++;
        expect(await exists(id)).toBe(true);
      }
    }
    console.log("checkout race outcomes", JSON.stringify(seen));
    expect(seen.kept + seen.gone).toBe(25);
  }, 120_000);

  test("money taken at Stripe means a paid card, whichever of the delete and the payment comes first", async () => {
    const seen = { paid: 0, deleted: 0 };
    for (let round = 0; round < 30; round++) {
      const { user, id, keys } = await draftWithFiles();
      // Stripe lets only an open session be paid, and expires only an open one: whichever comes first wins.
      const gateway = new FakeGateway();
      const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
      const [del] = await Promise.all([
        deleteDraft(deps(gateway), { userId: user.id, cardId: id }),
        (async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 20));
          if (gateway.sessions.get(sessionId)!.status === "open") gateway.pay(sessionId);
          await fulfill({ db: ctx.db, gateway, log: quiet }, sessionId).catch(() => {}); // the webhook, which may find the order gone
        })(),
      ]);
      const taken = gateway.sessions.get(sessionId)!.paid;
      if (taken) {
        seen.paid++;
        expect(del.kind).toBe("has_payment");
        expect(await exists(id)).toBe(true);
        expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
        expect(await there(...keys)).toBe(2);
      } else {
        seen.deleted++;
        expect(del.kind).toBe("deleted");
        expect(await exists(id)).toBe(false);
        expect(await there(...keys)).toBe(0);
      }
    }
    console.log("race outcomes", JSON.stringify(seen));
    expect(seen.paid + seen.deleted).toBe(30);
  }, 120_000);

  test("a checkout that is open at the moment of the lock stops the delete, so its payment can never land on a missing card", async () => {
    const { user, id } = await draftWithFiles();
    const { sessionId } = await buy(ctx.db, new FakeGateway(), { id, ownerId: user.id });
    let filesTouched = false;
    expect(await deleteDraftCard(ctx.db, { cardId: id, ownerId: user.id }, async () => void (filesTouched = true))).toEqual({ ok: false, reason: "pending" });
    expect([filesTouched, await exists(id), (await orderOf(ctx.db, sessionId)).status]).toEqual([false, true, "pending"]);
  });

  test("the database refuses to delete a card whose order was paid, even for a caller that skips the checks", async () => {
    const { user, id } = await draftWithFiles();
    const gateway = new FakeGateway();
    const { sessionId } = await buy(ctx.db, gateway, { id, ownerId: user.id });
    await markOrderPaid(ctx.db, { stripeSessionId: sessionId, paidAt: new Date(), receiptUrl: null });
    await expect((async () => ctx.db.card.delete({ where: { id } }))()).rejects.toThrow();
    expect(await deleteDraftCard(ctx.db, { cardId: id, ownerId: user.id }, async () => {})).toEqual({ ok: false, reason: "paid" });
    expect(await exists(id)).toBe(true);
  });
});

describe("an upload that is already on its way", () => {
  test("lands after the delete as a file with no card, which no one can read and the sweep takes", async () => {
    const { user, id } = await draftWithFiles();
    const real = await issueUpload({ db: ctx.db, storage, now: new Date() }, user.id, id, { contentType: "image/png", bytes: 3 });
    if (!real.ok) throw new Error("upload refused");
    await deleteDraft(deps(), { userId: user.id, cardId: id });
    expect((await put(real.upload.key, real.upload.uploadUrl)).ok).toBe(true); // the URL was issued before the delete, so the bucket takes it
    expect(await there(real.upload.key)).toBe(1);

    const now = new Date();
    expect(await sweepOrphanFiles({ db: ctx.db, storage, now, log: quiet }, { dryRun: false })).toMatchObject({ failed: 0 });
    expect(await there(real.upload.key)).toBe(1); // too young: it may belong to something on its way
    const later = new Date(now.getTime() + ORPHAN_MIN_AGE_MS + 60_000);
    expect(await sweepOrphanFiles({ db: ctx.db, storage, now: later, log: quiet }, { dryRun: true })).toMatchObject({ folders: expect.any(Number) });
    expect(await there(real.upload.key)).toBe(1); // a dry run deletes nothing
    await sweepOrphanFiles({ db: ctx.db, storage, now: later, log: quiet }, { dryRun: false });
    expect(await there(real.upload.key)).toBe(0);
  }, 60_000);

  test("the sweep never takes the files of a card that exists", async () => {
    const { keys } = await draftWithFiles();
    await sweepOrphanFiles({ db: ctx.db, storage, now: new Date(Date.now() + 10 * ORPHAN_MIN_AGE_MS), log: quiet }, { dryRun: false });
    expect(await there(...keys)).toBe(2);
  });

  test("an upload request and a delete at the same moment never end in an error", async () => {
    for (let round = 0; round < 10; round++) {
      const { user, id } = await draftWithFiles();
      const [del, up] = await Promise.all([
        deleteDraft(deps(), { userId: user.id, cardId: id }),
        (async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          return issueUpload({ db: ctx.db, storage, now: new Date() }, user.id, id, { contentType: "image/png", bytes: 3 });
        })(),
      ]);
      expect(del.kind).toBe("deleted");
      expect(up.ok || (up.failure as { kind: string }).kind === "not_found").toBe(true);
    }
  }, 60_000);
});
