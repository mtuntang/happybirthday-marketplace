import { describe, expect, test } from "bun:test";
import { createDraft, createPendingOrder, markOrderPaid, markOrderRefunded, saveSpec } from "@hbm/db";
import { CardSpec, assetPolicy, parseAssetKey, type AssetKey } from "@hbm/spec";
import { makeUser, useTestDb } from "../../../packages/db/test/helpers";
import { failureResponse } from "../lib/api";
import { collageKeyProblems } from "../lib/collage";
import { checkNewSpecAssets, checkSpecAssets, discardAsset, issueUpload, assetReadUrl, cardDownload, type AssetStorage } from "../lib/uploads";

const ctx = useTestDb();

/** A bucket in memory. `objects` holds what is "uploaded", and `deleted` the keys asked to go. */
function fakeStorage() {
  const objects = new Set<string>();
  const deleted: string[] = [];
  const storage: AssetStorage = {
    presignUpload: async (key, { contentType, contentLength }) => `http://bucket.test/put/${key}?type=${contentType}&len=${contentLength}`,
    presignRead: async (key, { expiresIn, downloadAs } = {}) => `http://bucket.test/get/${key}?ttl=${expiresIn}${downloadAs === undefined ? "" : `&as=${downloadAs}`}`,
    headAsset: async (key) => (objects.has(key) ? { bytes: 1, contentType: "image/png" } : null),
    deleteAsset: async (key) => {
      deleted.push(key);
      objects.delete(key);
    },
  };
  return { storage, objects, deleted };
}

const NOW = new Date("2026-12-10T12:00:00.000Z");
const DAY = 86_400_000;
const letter = () => ({
  v: 1,
  occasion: "birthday",
  scenery: "meadow",
  character: "pup",
  recipient: { name: "Maya", age: 7 },
  message: { body: "Cake.", from: "Alex" },
  lock: { opensOn: null, password: null },
  reward: { kind: "letter", paragraphs: ["Happy day!"], sign: "with love" },
});
const collage = (...srcs: string[]) => CardSpec.parse({ ...letter(), reward: { kind: "collage", items: srcs.map((src) => ({ src, alt: "" })) } });
const srcOf = (key: string) => `/assets/${key}`;

async function setup() {
  const { storage, objects, deleted } = fakeStorage();
  const deps = { db: ctx.db, storage, now: NOW };
  const owner = await makeUser(ctx.db);
  const { id } = await createDraft(ctx.db, owner.id, letter());
  const upload = async (contentType = "image/png", bytes = 1000, as = owner.id, cardId = id) => issueUpload(deps, as, cardId, { contentType, bytes });
  /** Upload a file the way the builder does: ask, then the bytes land in the bucket. */
  const stored = async (cardId = id) => {
    const res = await issueUpload(deps, owner.id, cardId, { contentType: "image/png", bytes: 10 });
    if (!res.ok) throw new Error("upload refused");
    objects.add(res.upload.key);
    return res.upload.key;
  };
  const pay = async (daysAgo = 0) => {
    const stripeSessionId = `cs_up_${crypto.randomUUID()}`;
    await createPendingOrder(ctx.db, { cardId: id, userId: owner.id, stripeSessionId, amountCents: 500, currency: "cad" });
    await markOrderPaid(ctx.db, { stripeSessionId, paidAt: new Date(NOW.getTime() - daysAgo * DAY), receiptUrl: null });
    return stripeSessionId;
  };
  return { deps, owner, id, objects, deleted, upload, stored, pay };
}

const failureOf = (res: { ok: boolean; failure?: unknown }) => (res.ok ? null : (res.failure as Parameters<typeof failureResponse>[0]));

describe("issueUpload", () => {
  test("a draft's owner gets a key under their card, its path, and a URL pinned to the file", async () => {
    const { id, upload } = await setup();
    const res = await upload("image/jpeg", 123_456);
    if (!res.ok) throw new Error("refused");
    expect(res.upload.key).toMatch(new RegExp(`^cards/${id}/[0-9a-f-]{36}\\.jpg$`));
    expect(parseAssetKey(res.upload.key)).toBe(res.upload.key);
    expect(res.upload.src).toBe(`/assets/${res.upload.key}`);
    expect(res.upload.uploadUrl).toContain(`type=image/jpeg&len=123456`);
  });

  test("a card inside its edit window takes uploads, and a closed one gets 409", async () => {
    const open = await setup();
    await open.pay(1);
    expect((await open.upload()).ok).toBe(true);

    const closed = await setup();
    await closed.pay(8);
    const res = await closed.upload();
    expect(failureOf(res)).toEqual({ kind: "closed" });
    expect(failureResponse(failureOf(res)!).status).toBe(409);
  });

  test("someone else's card and a card that does not exist are the same 404", async () => {
    const { id, upload } = await setup();
    const stranger = await makeUser(ctx.db);
    expect(failureOf(await upload("image/png", 10, stranger.id, id))).toEqual({ kind: "not_found" });
    expect(failureOf(await upload("image/png", 10, stranger.id, crypto.randomUUID()))).toEqual({ kind: "not_found" });
    expect(failureOf(await upload("image/png", 10, stranger.id, "not-a-uuid"))).toEqual({ kind: "not_found" });
  });

  test("checkUpload's refusals come back as 422 with the reason", async () => {
    const { upload } = await setup();
    const cases: [string, number, string][] = [
      ["image/svg+xml", 100, "type"],
      ["text/html", 100, "type"],
      ["image/png", 0, "empty"],
      ["image/png", assetPolicy.limits.image.maxBytes + 1, "too-large"],
      ["image/png", -5, "size"],
      ["image/png", 1.5, "size"],
    ];
    for (const [type, bytes, reason] of cases) {
      const failure = failureOf(await upload(type, bytes));
      expect(failure).toEqual({ kind: "upload_refused", reason: reason as never });
      const res = failureResponse(failure!);
      expect(res.status).toBe(422);
      expect((await res.json()).reason).toBe(reason);
    }
  });

  test("a full collage refuses a 25th photo, counted from the saved card", async () => {
    const { owner, id, upload } = await setup();
    const full = collage(...Array.from({ length: assetPolicy.maxItemsPerCard }, () => srcOf(`cards/${id}/${crypto.randomUUID()}.png`)));
    await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec: full, now: NOW });
    expect(failureOf(await upload())).toEqual({ kind: "upload_refused", reason: "too-many" });
  });

  test("a card with 10 videos refuses another video, at the upload and at the save, and takes a photo", async () => {
    const { owner, id, upload } = await setup();
    const video = () => srcOf(`cards/${id}/${crypto.randomUUID()}.mp4`);
    const ten = Array.from({ length: assetPolicy.maxVideosPerCard }, video);
    await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec: collage(...ten), now: NOW });
    expect(failureOf(await upload("video/mp4", 1000))).toEqual({ kind: "upload_refused", reason: "too-many-videos" });
    expect((await upload()).ok).toBe(true);
    expect(collageKeyProblems(id, collage(...ten))).toEqual([]);
    expect(collageKeyProblems(id, collage(...ten, video())).map((p) => p.path)).toEqual(["reward.items.10.src"]);
  });

  test("an account's uploads are capped across its cards, even when every request arrives at once", async () => {
    const { deps, owner, id } = await setup();
    const other = await createDraft(ctx.db, owner.id, letter());
    const clip = { contentType: "video/mp4", bytes: assetPolicy.limits.video.maxBytes };
    const fits = assetPolicy.accountUploadBytes / clip.bytes;
    for (let i = 0; i < fits - 3; i++) expect((await issueUpload(deps, owner.id, id, clip)).ok).toBe(true);

    const rush = await Promise.all(Array.from({ length: 10 }, (_, i) => issueUpload(deps, owner.id, i % 2 ? id : other.id, clip)));
    expect(rush.filter((r) => r.ok)).toHaveLength(3);
    expect(rush.filter((r) => !r.ok).map(failureOf)).toEqual(Array(7).fill({ kind: "upload_refused", reason: "quota" }));

    const stranger = await setup();
    expect((await stranger.upload("video/mp4", clip.bytes)).ok).toBe(true); // someone else's space is their own
  });

  test("paying for a card adds upload space", async () => {
    const { id, upload, pay } = await setup();
    await ctx.db.card.update({ where: { id }, data: { uploadedKb: assetPolicy.accountUploadBytes / 1024 } });
    expect(failureOf(await upload())).toEqual({ kind: "upload_refused", reason: "quota" });
    await pay();
    expect((await upload()).ok).toBe(true);
  });

  test("a body that is not {contentType, bytes} is a 400", async () => {
    const { deps, owner, id } = await setup();
    for (const body of [undefined, null, "png", {}, { contentType: "image/png" }, { contentType: 5, bytes: 5 }, { contentType: "image/png", bytes: "5" }]) {
      expect(failureOf(await issueUpload(deps, owner.id, id, body))).toEqual({ kind: "invalid_json" });
    }
  });
});

describe("checkSpecAssets", () => {
  test("a spec whose photos are this card's and in the bucket passes", async () => {
    const { deps, owner, id, stored } = await setup();
    const spec = collage(srcOf(await stored()), srcOf(await stored()));
    expect(await checkSpecAssets(deps, owner.id, id, spec)).toBeNull();
  });

  test("a letter always passes", async () => {
    const { deps, owner, id } = await setup();
    expect(await checkSpecAssets(deps, owner.id, id, CardSpec.parse(letter()))).toBeNull();
  });

  test("another card's photo is refused, even one that exists in the bucket", async () => {
    const a = await setup();
    const b = await setup();
    const theirs = await a.stored();
    const shared = { ...b.deps, storage: a.deps.storage }; // one bucket, two cards
    const failure = await checkSpecAssets(shared, b.owner.id, b.id, collage(srcOf(theirs)));
    expect(failure).toEqual({ kind: "invalid_spec", issues: [{ path: "reward.items.0.src", message: "this photo belongs to another card" }] });
    expect(failureResponse(failure!).status).toBe(422);
  });

  test("one foreign photo among good ones names that item", async () => {
    const a = await setup();
    const b = await setup();
    const shared = { ...b.deps, storage: a.deps.storage };
    const mine = await b.stored();
    a.objects.add(mine);
    const foreign = await a.stored();
    const failure = await checkSpecAssets(shared, b.owner.id, b.id, collage(srcOf(mine), srcOf(foreign)));
    expect(failure?.kind === "invalid_spec" && failure.issues.map((i) => i.path)).toEqual(["reward.items.1.src"]);
  });

  test("the same photo twice in one collage is refused at the second item, with a reason", async () => {
    const { deps, owner, id, stored } = await setup();
    const a = srcOf(await stored());
    const b = srcOf(await stored());
    const failure = await checkSpecAssets(deps, owner.id, id, collage(a, b, a, a));
    expect(failure).toEqual({
      kind: "invalid_spec",
      issues: [
        { path: "reward.items.2.src", message: "this photo is already in the collage" },
        { path: "reward.items.3.src", message: "this photo is already in the collage" },
      ],
    });
    expect(failureResponse(failure!).status).toBe(422);
    expect(await checkSpecAssets(deps, owner.id, id, collage(a, b))).toBeNull(); // the same two once each are fine
  });

  test("a photo that was never uploaded is refused", async () => {
    const { deps, owner, id } = await setup();
    const failure = await checkSpecAssets(deps, owner.id, id, collage(srcOf(`cards/${id}/${crypto.randomUUID()}.png`)));
    expect(failure).toEqual({ kind: "invalid_spec", issues: [{ path: "reward.items.0.src", message: "this photo was not uploaded" }] });
  });

  test("a photo the saved card already shows is not looked up again", async () => {
    const { deps, owner, id, stored, objects } = await setup();
    const key = await stored();
    await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec: collage(srcOf(key)), now: NOW });
    objects.clear(); // gone from the bucket: only a lookup would notice
    expect(await checkSpecAssets(deps, owner.id, id, collage(srcOf(key)))).toBeNull();
  });

  test("someone else's card is 404 before any photo is looked at, and a closed card is 409", async () => {
    const { deps, id, pay, stored } = await setup();
    const stranger = await makeUser(ctx.db);
    const spec = collage(srcOf(await stored()));
    expect(await checkSpecAssets(deps, stranger.id, id, spec)).toEqual({ kind: "not_found" });
    await pay(8);
    const owner = await ctx.db.card.findUniqueOrThrow({ where: { id }, select: { ownerId: true } });
    expect(await checkSpecAssets(deps, owner.ownerId, id, spec)).toEqual({ kind: "closed" });
  });
});

describe("checkNewSpecAssets", () => {
  test("a card being created owns no photos, so any collage is refused and a letter is fine", () => {
    expect(checkNewSpecAssets(CardSpec.parse(letter()))).toBeNull();
    const failure = checkNewSpecAssets(collage(srcOf(`cards/${crypto.randomUUID()}/${crypto.randomUUID()}.png`)));
    expect(failure?.kind).toBe("invalid_spec");
  });
});

describe("discardAsset", () => {
  test("deletes a photo the saved card does not show", async () => {
    const { deps, owner, id, stored, deleted } = await setup();
    const key = await stored();
    expect((await discardAsset(deps, owner.id, id, key.split("/")[2]!)).ok).toBe(true);
    expect(deleted).toEqual([key]);
  });

  test("refuses a photo the saved card still shows, so a live card never has a hole", async () => {
    const { deps, owner, id, stored, deleted } = await setup();
    const key = await stored();
    await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec: collage(srcOf(key)), now: NOW });
    expect(failureOf(await discardAsset(deps, owner.id, id, key.split("/")[2]!))).toEqual({ kind: "in_use" });
    expect(deleted).toEqual([]);
  });

  test("a card remembers the photos given up last, and not every one there ever was", async () => {
    const { deps, owner, id, objects, stored } = await setup();
    const old = Array.from({ length: 600 }, () => `cards/${id}/${crypto.randomUUID()}.png`);
    await ctx.db.card.update({ where: { id }, data: { discardedKeys: old } });
    const key = await stored();
    expect(await discardAsset(deps, owner.id, id, key.split("/")[2]!)).toEqual({ ok: true });
    const { discardedKeys } = await ctx.db.card.findUniqueOrThrow({ where: { id } });
    expect(discardedKeys.length).toBeLessThanOrEqual(500);
    expect(discardedKeys).toContain(key);
    objects.add(key); // its upload lands late: the card still refuses it
    expect(await saveSpec(ctx.db, { cardId: id, ownerId: owner.id, spec: collage(srcOf(key)), now: NOW })).toMatchObject({ ok: false, reason: "photo_gone" });
  });

  test("only the owner, and not after the window closes", async () => {
    const { deps, owner, id, stored, deleted, pay } = await setup();
    const key = await stored();
    const file = key.split("/")[2]!;
    const stranger = await makeUser(ctx.db);
    expect(failureOf(await discardAsset(deps, stranger.id, id, file))).toEqual({ kind: "not_found" });
    await pay(8);
    expect(failureOf(await discardAsset(deps, owner.id, id, file))).toEqual({ kind: "closed" });
    expect(deleted).toEqual([]);
  });

  test("a file name that is not an asset of this card is a 404 and deletes nothing", async () => {
    const { deps, owner, id, deleted } = await setup();
    for (const file of ["", "..", "x.png", `${crypto.randomUUID()}.svg`, `${crypto.randomUUID()}.PNG`, "../../cards", encodeURIComponent(`../${crypto.randomUUID()}/${crypto.randomUUID()}.png`)]) {
      expect(failureOf(await discardAsset(deps, owner.id, id, file))).toEqual({ kind: "not_found" });
    }
    expect(deleted).toEqual([]);
  });

  test("card A's file named under card B deletes nothing of A's", async () => {
    const a = await setup();
    const b = await setup();
    const theirs = (await a.stored()).split("/")[2]!;
    // The key is built from the card in the URL, so this is `cards/<B>/<A's file>`: a key that holds nothing.
    await discardAsset({ ...b.deps, storage: a.deps.storage }, b.owner.id, b.id, theirs);
    expect(a.objects.size).toBe(1);
    expect(a.deleted).toEqual([`cards/${b.id}/${theirs}`]);
  });
});

describe("assetReadUrl", () => {
  const read = async (s: Awaited<ReturnType<typeof setup>>, userId: string | null, key: string) => assetReadUrl(s.deps, userId, srcOf(key));

  test("an unpaid card's photo is the owner's alone", async () => {
    const s = await setup();
    const key = await s.stored();
    const stranger = await makeUser(ctx.db);
    expect(await read(s, s.owner.id, key)).toBe(`http://bucket.test/get/${key}?ttl=60`);
    expect(await read(s, stranger.id, key)).toBeNull();
    expect(await read(s, null, key)).toBeNull();
  });

  test("a paid card's photo is open to anyone, and a refund shuts it again", async () => {
    const s = await setup();
    const key = await s.stored();
    const session = await s.pay();
    expect(await read(s, null, key)).not.toBeNull();
    await markOrderRefunded(ctx.db, session);
    expect(await read(s, null, key)).toBeNull();
    expect(await read(s, s.owner.id, key)).not.toBeNull();
  });

  test("anything but an exact asset path is null, and never reaches the database", async () => {
    const s = await setup();
    const key = await s.stored();
    const [cardPart, file] = [key.split("/")[1]!, key.split("/")[2]!];
    for (const path of [
      "/assets/",
      "/assets",
      `/assets/cards/${cardPart}`,
      `/assets/cards/${cardPart}/`,
      `/assets/cards/${cardPart}/${file.toUpperCase()}`,
      `/assets/cards%2F${cardPart}%2F${file}`,
      `/assets/cards/${cardPart}/../${cardPart}/${file}`,
      `/assets/cards/${cardPart}/${file}?x=1`,
      `/assets//cards/${cardPart}/${file}`,
      `/other/${key}`,
      `/assets/cards/${cardPart}/${file.replace(/\.png$/, ".svg")}`,
    ]) {
      expect(await assetReadUrl(s.deps, s.owner.id, path)).toBeNull();
    }
  });

  test("a well-formed key for a card that does not exist is null", async () => {
    const s = await setup();
    expect(await read(s, s.owner.id, `cards/${crypto.randomUUID()}/${crypto.randomUUID()}.png`)).toBeNull();
  });
});

describe("saving and downloading a collage", () => {
  /** A card whose saved collage shows a photo, then a clip, then a photo. */
  async function withCollage() {
    const s = await setup();
    const clip = await s.upload("video/mp4", 10);
    if (!clip.ok) throw new Error("clip refused");
    const keys: AssetKey[] = [await s.stored(), clip.upload.key, await s.stored()];
    s.objects.add(clip.upload.key);
    await saveSpec(ctx.db, { cardId: s.id, ownerId: s.owner.id, spec: collage(...keys.map(srcOf)), now: NOW });
    return { ...s, keys };
  }

  test("one file is read with a name that says whose it is and where it sits", async () => {
    const s = await withCollage();
    expect(await assetReadUrl(s.deps, s.owner.id, srcOf(s.keys[1]!), true)).toBe(`http://bucket.test/get/${s.keys[1]}?ttl=60&as=maya-02.mp4`);
    expect(await assetReadUrl(s.deps, s.owner.id, srcOf(s.keys[0]!), false)).toBe(`http://bucket.test/get/${s.keys[0]}?ttl=60`);
  });

  test("a download follows the same access rule as a view: owner while unpaid, anyone once paid, the owner alone after a refund", async () => {
    const s = await withCollage();
    const stranger = await makeUser(ctx.db);
    const url = (userId: string | null) => assetReadUrl(s.deps, userId, srcOf(s.keys[0]!), true);
    const zip = (userId: string | null) => cardDownload(s.deps, userId, s.id);
    expect(await url(null)).toBeNull();
    expect(await url(stranger.id)).toBeNull();
    expect(await zip(null)).toBeNull();
    expect(await zip(s.owner.id)).not.toBeNull();
    const session = await s.pay();
    expect(await url(null)).not.toBeNull();
    expect(await zip(null)).not.toBeNull();
    await markOrderRefunded(ctx.db, session);
    expect(await url(null)).toBeNull();
    expect(await zip(null)).toBeNull();
    expect(await zip(s.owner.id)).not.toBeNull();
  });

  test("the zip lists every file in collage order, named 01, 02, 03 with its own extension", async () => {
    const s = await withCollage();
    const download = await cardDownload(s.deps, s.owner.id, s.id);
    expect(download?.fileName).toBe("maya-pixel-party.zip");
    expect(download?.files.map((f) => f.name)).toEqual(["01.png", "02.mp4", "03.png"]);
    expect(download?.files.map((f) => f.key)).toEqual(s.keys);
  });

  test("a card showing a letter, or no card at all, has nothing to zip", async () => {
    const s = await setup();
    expect(await cardDownload(s.deps, s.owner.id, s.id)).toBeNull();
    expect(await cardDownload(s.deps, s.owner.id, crypto.randomUUID())).toBeNull();
  });
});

test("every key the routes hand out is an AssetKey", async () => {
  const { upload } = await setup();
  const res = await upload("image/gif", 5);
  if (!res.ok) throw new Error("refused");
  const key: AssetKey | null = parseAssetKey(res.upload.key);
  expect(key).toBe(res.upload.key);
});

describe("a card this version cannot read", () => {
  test("its owner can still save a repaired card and add a photo, and nobody else can", async () => {
    const { storage, objects } = fakeStorage();
    const deps = { db: ctx.db, storage, now: NOW };
    const owner = await makeUser(ctx.db);
    const { id } = await createDraft(ctx.db, owner.id, letter());
    await ctx.db.card.update({ where: { id }, data: { spec: { ...letter(), recipient: { name: "Maya \u{1F600}", age: 7 } } } });

    const issued = await issueUpload(deps, owner.id, id, { contentType: "image/png", bytes: 10 });
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    objects.add(issued.upload.key);
    expect(await checkSpecAssets(deps, owner.id, id, collage(issued.upload.src))).toBeNull();

    const stranger = await makeUser(ctx.db);
    expect(await checkSpecAssets(deps, stranger.id, id, collage(issued.upload.src))).toEqual({ kind: "not_found" });
    expect(await issueUpload(deps, stranger.id, id, { contentType: "image/png", bytes: 10 })).toEqual({ ok: false, failure: { kind: "not_found" } });
  });
});
