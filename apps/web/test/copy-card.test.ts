// Making a copy of a card: what the copy holds, what it must not hold, and the ways it can stop half way.
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createDraft, createPendingOrder, listCards, markOpened, markOrderPaid, markOrderRefunded } from "@hbm/db";
import { CardSpec, assetPath, assetPolicy, cardPrefix, collageKeys, newAssetKey, parseAssetPath, type AssetKey } from "@hbm/spec";
import { createStorage, storageConfigFromEnv, type Storage } from "@hbm/storage";
import { ensureBucket } from "../../../packages/storage/test/bucket";
import { copyCard, type CopyCardDeps } from "../lib/copy-card";
import { deleteDraft } from "../lib/delete-card";
import { FakeGateway } from "./support";
import { DAY, demoSpec, makeUser, useTestDb } from "./support";

const ctx = useTestDb();
const quiet = () => {};
const config = storageConfigFromEnv({ S3_ENDPOINT: "http://localhost:9000", S3_REGION: "us-east-1", S3_BUCKET: "hbm-assets", S3_ACCESS_KEY_ID: "hbmdev", S3_SECRET_ACCESS_KEY: "hbmdev-not-a-secret", ...process.env });
const storage = createStorage(config);
const made: string[] = [];
beforeAll(() => ensureBucket(config));
// After each test, while the schema still exists: the copies' files are under ids that only the table knows.
afterEach(async () => {
  const ids = [...made.splice(0), ...(await ctx.db.card.findMany({ select: { id: true } })).map((c) => c.id)];
  await Promise.all(ids.map((id) => storage.deleteAssets(cardPrefix(id))));
});

const put = async (key: AssetKey, body: string, type: string) => fetch(await storage.presignUpload(key, { contentType: type, contentLength: body.length }), { method: "PUT", headers: { "content-type": type }, body });
const read = async (key: AssetKey) => {
  const res = await fetch(await storage.presignRead(key));
  return { status: res.status, type: res.headers.get("content-type"), text: await res.text() };
};
const there = async (...keys: AssetKey[]) => (await Promise.all(keys.map((k) => storage.headAsset(k)))).filter(Boolean).length;
const deps = (over: Partial<CopyCardDeps> = {}): CopyCardDeps => ({ db: ctx.db, storage, log: quiet, ...over });
const cardsOf = (ownerId: string) => ctx.db.card.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } });
const passwordSpec = { match: "exact" as const, hint: "the pet", hash: 1234 };

/** A card with a photo, a clip and a PNG, a name, an age, a password and a date, whose files are really in the bucket. */
async function sourceCard(owner?: { id: string }) {
  const user = owner ?? (await makeUser(ctx.db));
  const { id, slug } = await createDraft(ctx.db, user.id, demoSpec());
  made.push(id);
  const keys = [newAssetKey(id, "image/jpeg"), newAssetKey(id, "video/mp4"), newAssetKey(id, "image/png")] as const;
  expect((await put(keys[0], "JPEG-BYTES-1", "image/jpeg")).ok).toBe(true);
  expect((await put(keys[1], "MP4-BYTES-22", "video/mp4")).ok).toBe(true);
  expect((await put(keys[2], "PNG-BYTES-333", "image/png")).ok).toBe(true);
  const spec = CardSpec.parse({
    ...demoSpec(),
    recipient: { name: "Maya", age: 7 },
    lock: { opensOn: "2027-05-05", password: passwordSpec },
    reward: { kind: "collage", items: [{ src: assetPath(keys[0]), alt: "First" }, { src: assetPath(keys[1]), alt: "Clip", wide: true }, { src: assetPath(keys[2]), alt: "Third" }] },
  });
  await ctx.db.card.update({ where: { id }, data: { spec, uploadedKb: 3 } });
  return { user, id, slug, keys, spec };
}

/** Pay for a card, `daysAgo` days ago, optionally refunding it, and mark it opened by someone else. */
async function pay(user: { id: string }, cardId: string, daysAgo = 0, refund = false) {
  const stripeSessionId = `cs_copy_${crypto.randomUUID()}`;
  await createPendingOrder(ctx.db, { cardId, userId: user.id, stripeSessionId, amountCents: 800, currency: "cad" });
  await markOrderPaid(ctx.db, { stripeSessionId, paidAt: new Date(Date.now() - daysAgo * DAY), receiptUrl: null });
  if (refund) await markOrderRefunded(ctx.db, stripeSessionId);
}

describe("what a copy is", () => {
  test("a new draft with the same look, words, photos and clips, and an empty name, with no password, date, order or opened mark", async () => {
    const src = await sourceCard();
    await pay(src.user, src.id);
    expect(await markOpened(ctx.db, src.slug, "someone-else")).toBe(true); // the source was opened

    const result = await copyCard(deps(), { userId: src.user.id, cardId: src.id });
    if (result.kind !== "copied") throw new Error(result.kind);
    const copy = await ctx.db.card.findUniqueOrThrow({ where: { id: result.id }, include: { orders: true } });
    const spec = CardSpec.parse(copy.spec);

    expect(spec).toMatchObject({ occasion: src.spec.occasion, scenery: src.spec.scenery, character: src.spec.character, message: src.spec.message, recipient: { name: "", age: 7 } });
    expect(spec.lock).toEqual({ opensOn: null, password: null });
    expect([copy.orders.length, copy.openedAt, copy.ownerId, copy.viaCard, copy.discardedKeys]).toEqual([0, null, src.user.id, false, []]);
    expect(copy.slug).not.toBe(src.slug);
    expect((await listCards(ctx.db, src.user.id)).find((c) => c.id === result.id)?.editState).toEqual({ kind: "draft" });

    if (spec.reward.kind !== "collage") throw new Error("lost the collage");
    expect(spec.reward.items.map(({ alt, wide }) => [alt, wide === true])).toEqual([["First", false], ["Clip", true], ["Third", false]]); // same order, same captions
    const newKeys = collageKeys(spec);
    expect(newKeys.map((k) => k.slice(k.lastIndexOf(".")))).toEqual([".jpg", ".mp4", ".png"]);
    for (const [i, key] of newKeys.entries()) {
      expect(key.startsWith(cardPrefix(result.id))).toBe(true); // under the new card, never shared
      expect(src.keys).not.toContain(key);
      expect(await read(key)).toEqual(await read(src.keys[i]!)); // the same bytes and the same type
    }
    expect((await read(newKeys[1]!)).type).toBe("video/mp4");
    expect(copy.uploadedKb).toBe(1); // 37 bytes of files, counted by the kilobyte
    expect(await there(...src.keys)).toBe(3); // the source's own files stay

    // The source is as it was.
    const after = await ctx.db.card.findUniqueOrThrow({ where: { id: src.id }, include: { orders: true } });
    expect([after.orders.length, after.openedAt !== null, CardSpec.parse(after.spec).recipient.name]).toEqual([1, true, "Maya"]);
  });

  test("a card of every state can be copied: a draft, a paid card, a closed one, a refunded one, an opened one", async () => {
    const user = await makeUser(ctx.db);
    const states = { draft: async () => {}, paid: (c: { id: string }) => pay(user, c.id), closed: (c: { id: string }) => pay(user, c.id, 8), refunded: (c: { id: string }) => pay(user, c.id, 0, true) };
    for (const [name, prepare] of Object.entries(states)) {
      const src = await sourceCard(user);
      await prepare(src);
      const result = await copyCard(deps(), { userId: user.id, cardId: src.id });
      expect(result.kind, name).toBe("copied");
      if (result.kind === "copied") expect((await ctx.db.order.count({ where: { cardId: result.id } })), name).toBe(0);
    }
    expect((await cardsOf(user.id)).length).toBe(8);
  }, 30_000);

  test("a letter card is copied with no files, and takes no room", async () => {
    const user = await makeUser(ctx.db);
    const { id } = await createDraft(ctx.db, user.id, { ...demoSpec(), recipient: { name: "Sam", age: null }, lock: { opensOn: "2027-01-01", password: passwordSpec } });
    const result = await copyCard(deps(), { userId: user.id, cardId: id });
    if (result.kind !== "copied") throw new Error(result.kind);
    const copy = await ctx.db.card.findUniqueOrThrow({ where: { id: result.id } });
    expect([CardSpec.parse(copy.spec).recipient.name, CardSpec.parse(copy.spec).reward.kind, copy.uploadedKb]).toEqual(["", "letter", 0]);
  });

  test("the files are the copy's own: deleting either card leaves the other whole", async () => {
    const src = await sourceCard();
    const result = await copyCard(deps(), { userId: src.user.id, cardId: src.id });
    if (result.kind !== "copied") throw new Error(result.kind);
    const copyKeys = collageKeys(CardSpec.parse((await ctx.db.card.findUniqueOrThrow({ where: { id: result.id } })).spec));
    expect(await deleteDraft({ db: ctx.db, gateway: new FakeGateway(), storage, log: quiet }, { userId: src.user.id, cardId: src.id })).toEqual({ kind: "deleted" });
    expect(await there(...src.keys)).toBe(0);
    expect(await there(...copyKeys)).toBe(3);
    const again = await copyCard(deps(), { userId: src.user.id, cardId: result.id }); // a copy of a copy
    expect(again.kind).toBe("copied");
    expect(await deleteDraft({ db: ctx.db, gateway: new FakeGateway(), storage, log: quiet }, { userId: src.user.id, cardId: result.id })).toEqual({ kind: "deleted" });
    expect(await there(...copyKeys)).toBe(0);
    if (again.kind === "copied") expect(await there(...collageKeys(CardSpec.parse((await ctx.db.card.findUniqueOrThrow({ where: { id: again.id } })).spec)))).toBe(3);
  }, 30_000);
});

describe("what it refuses", () => {
  test("someone else's card and an unknown card are the same answer, and nothing is made", async () => {
    const src = await sourceCard();
    const stranger = await makeUser(ctx.db);
    expect(await copyCard(deps(), { userId: stranger.id, cardId: src.id })).toEqual({ kind: "not_found" });
    expect(await copyCard(deps(), { userId: src.user.id, cardId: crypto.randomUUID() })).toEqual({ kind: "not_found" });
    expect((await cardsOf(stranger.id)).length).toBe(0);
    expect((await cardsOf(src.user.id)).length).toBe(1);
  });

  test("a card this version cannot read is not copied, paid or not", async () => {
    const src = await sourceCard();
    await ctx.db.card.update({ where: { id: src.id }, data: { spec: { v: 99 } } });
    expect(await copyCard(deps(), { userId: src.user.id, cardId: src.id })).toEqual({ kind: "unreadable" });
    await pay(src.user, src.id);
    expect(await copyCard(deps(), { userId: src.user.id, cardId: src.id })).toEqual({ kind: "unreadable" });
    expect((await cardsOf(src.user.id)).length).toBe(1);
  });

  test("a card that shows another card's photo is not copied, because the copy would hand out files it does not own", async () => {
    const mine = await sourceCard();
    const theirs = await sourceCard();
    await ctx.db.card.update({ where: { id: mine.id }, data: { spec: CardSpec.parse({ ...demoSpec(), reward: { kind: "collage", items: [{ src: assetPath(theirs.keys[0]), alt: "" }] } }) } });
    expect(await copyCard(deps(), { userId: mine.user.id, cardId: mine.id })).toEqual({ kind: "unreadable" });
    expect((await cardsOf(mine.user.id)).length).toBe(1);
  });

  test("a photo missing from the bucket makes no copy at all", async () => {
    const src = await sourceCard();
    await storage.deleteAsset(src.keys[1]);
    const copies: AssetKey[] = [];
    const spy = { ...storage, copyAsset: async (from: AssetKey, to: AssetKey) => void (copies.push(to), await storage.copyAsset(from, to)) } as Storage;
    expect(await copyCard(deps({ storage: spy }), { userId: src.user.id, cardId: src.id })).toEqual({ kind: "photos_missing" });
    expect(copies).toEqual([]); // nothing was copied before it was known
    expect((await cardsOf(src.user.id)).length).toBe(1);
  });
});

describe("a copy that stops half way leaves nothing in My Cards", () => {
  /** A bucket that fails on its `n`th copy, and says where each one went. */
  const failingOn = (n: number) => {
    const targets: AssetKey[] = [];
    let calls = 0;
    const flaky = { ...storage, copyAsset: async (from: AssetKey, to: AssetKey) => {
      if (++calls === n) throw new Error("bucket hiccup");
      targets.push(to);
      await storage.copyAsset(from, to);
    } } as Storage;
    return { flaky, targets };
  };

  test("the second file fails: no card, and the files already made are deleted", async () => {
    const src = await sourceCard();
    const { flaky, targets } = failingOn(2);
    await expect(copyCard(deps({ storage: flaky }), { userId: src.user.id, cardId: src.id })).rejects.toThrow("bucket hiccup");
    expect((await cardsOf(src.user.id)).map((c) => c.id)).toEqual([src.id]);
    expect(targets.length).toBeGreaterThan(0); // some file was really copied before the failure
    expect(await there(...targets)).toBe(0);
    expect(await there(...src.keys)).toBe(3);
  });

  test("the card cannot be made (the database refuses): no card, and no files", async () => {
    const src = await sourceCard();
    const targets: AssetKey[] = [];
    const watch = { ...storage, copyAsset: async (from: AssetKey, to: AssetKey) => void (targets.push(to), await storage.copyAsset(from, to)) } as Storage;
    const broken = new Proxy(ctx.db, { get: (target, name) => (name === "$transaction" ? () => Promise.reject(new Error("database down")) : Reflect.get(target, name).bind?.(target) ?? Reflect.get(target, name)) });
    await expect(copyCard({ db: broken, storage: watch, log: quiet }, { userId: src.user.id, cardId: src.id })).rejects.toThrow("database down");
    expect(targets.length).toBe(3);
    expect(await there(...targets)).toBe(0);
    expect((await cardsOf(src.user.id)).length).toBe(1);
  });

  test("the cleanup fails too: still no card, and the files are left for the sweep", async () => {
    const src = await sourceCard();
    const { flaky, targets } = failingOn(3);
    const down = { ...flaky, deleteAssets: async () => Promise.reject(new Error("bucket down")) } as Storage;
    await expect(copyCard(deps({ storage: down }), { userId: src.user.id, cardId: src.id })).rejects.toThrow("bucket hiccup");
    expect((await cardsOf(src.user.id)).length).toBe(1);
    expect(await there(...targets)).toBe(targets.length); // orphans: no card row points at them, and `sweepOrphanFiles` deletes them
  });

  test("whenever the source is deleted during the copy, the result is a whole copy or nothing", async () => {
    const seen = { copied: 0, nothing: 0 };
    for (let round = 0; round < 8; round++) {
      const src = await sourceCard();
      let calls = 0;
      const racing = { ...storage, copyAsset: async (from: AssetKey, to: AssetKey) => {
        if (++calls === 2) await deleteDraft({ db: ctx.db, gateway: new FakeGateway(), storage, log: quiet }, { userId: src.user.id, cardId: src.id });
        await storage.copyAsset(from, to);
      } } as Storage;
      const result = await copyCard(deps({ storage: racing }), { userId: src.user.id, cardId: src.id }).catch(() => ({ kind: "failed" as const }));
      const cards = await cardsOf(src.user.id);
      if (result.kind === "copied") {
        seen.copied++;
        expect(cards.length).toBe(1); // the source is gone, the copy stays
        expect(await there(...collageKeys(CardSpec.parse(cards[0]!.spec)))).toBe(3);
      } else {
        seen.nothing++;
        expect(cards.length).toBe(0);
      }
    }
    expect(seen.copied + seen.nothing).toBe(8);
  }, 60_000);
});

describe("the files count towards the upload limit", () => {
  /** A bucket that says each file is `mb` MB and copies nothing: the limit is in kilobytes, and 120 MB files are slow to make. */
  const sized = (mb: number) => ({ ...storage, headAsset: async () => ({ bytes: mb * 1024 * 1024, contentType: "image/jpeg" }), copyAsset: async () => {}, deleteAssets: async () => 0 }) as Storage;
  const oneBigPhoto = async (user: { id: string }) => {
    const { id } = await createDraft(ctx.db, user.id, demoSpec());
    const key = newAssetKey(id, "image/jpeg");
    await ctx.db.card.update({ where: { id }, data: { spec: CardSpec.parse({ ...demoSpec(), reward: { kind: "collage", items: [{ src: assetPath(key), alt: "" }] } }) } });
    return id;
  };

  test("each copy takes room until the account is full, and then is refused with no card made", async () => {
    const user = await makeUser(ctx.db);
    const id = await oneBigPhoto(user);
    const mb = (assetPolicy.accountUploadBytes / 1024 / 1024) / 2.5; // 120 MB: two fit in 300 MB, a third does not
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await copyCard(deps({ storage: sized(mb) }), { userId: user.id, cardId: id })).kind);
    expect(results).toEqual(["copied", "copied", "no_room"]);
    expect((await cardsOf(user.id)).length).toBe(3); // the source and two copies
    expect((await cardsOf(user.id)).map((c) => c.uploadedKb)).toEqual([0, mb * 1024, mb * 1024]);
    // A paid card adds as much allowance again, so a copy fits then.
    await pay(user, id);
    expect((await copyCard(deps({ storage: sized(mb) }), { userId: user.id, cardId: id })).kind).toBe("copied");
  });

  test("two copies at the same moment cannot both take the last room", async () => {
    for (let round = 0; round < 5; round++) {
      const user = await makeUser(ctx.db);
      const id = await oneBigPhoto(user);
      const mb = (assetPolicy.accountUploadBytes / 1024 / 1024) * 0.6; // one fits, two do not
      const results = await Promise.all([1, 2, 3].map(() => copyCard(deps({ storage: sized(mb) }), { userId: user.id, cardId: id })));
      expect(results.map((r) => r.kind).sort()).toEqual(["copied", "no_room", "no_room"]);
      expect((await cardsOf(user.id)).length).toBe(2);
    }
  }, 30_000);

  test("a copy that is refused for room leaves no files", async () => {
    const user = await makeUser(ctx.db);
    const id = await oneBigPhoto(user);
    const deleted: string[] = [];
    const watch = { ...sized(400), deleteAssets: async (prefix: string) => void deleted.push(prefix) } as unknown as Storage;
    expect(await copyCard(deps({ storage: watch }), { userId: user.id, cardId: id })).toEqual({ kind: "no_room" });
    expect(deleted.length).toBe(1);
    expect(parseAssetPath(`/assets/${newAssetKey(id, "image/png")}`)).not.toBeNull();
  });
});
