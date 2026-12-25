// Random lives of a few cards: people create, save, upload, delete, pay, refund and wait, in any order, and after every
// step each law is checked against the real database. `LAWS_RUNS` sets how many lives (CI runs a few hundred).
import { expect, test } from "bun:test";
import { clearStalePhotos, createDraft, findOrderByPaymentIntent, getLiveCard, getOwnedCard, markOrderExpired, markOrderRefunded, saveSpec } from "@hbm/db";
import { CardSpec, assetPolicy, collageKeys, parseCardSpec, type AssetKey } from "@hbm/spec";
import * as fc from "fast-check";
import { startCheckout } from "../lib/checkout";
import { fulfill } from "../lib/fulfill";
import { defaultLetter } from "../app/design/draft";
import { assetReadUrl, checkSpecAssets, discardAsset, issueUpload, type AssetStorage } from "../lib/uploads";
import { DAY, FakeGateway, demoSpec, makeUser, useTestDb } from "./support";

const ctx = useTestDb();
const RUNS = Number(process.env.LAWS_RUNS ?? 100);
const quiet = () => {};

type Upload = { key: AssetKey; cardId: string; until: number };

class Life {
  gateway = new FakeGateway();
  now = Date.parse("2026-12-01T12:00:00.000Z");
  users: string[] = [];
  cards: { id: string; slug: string; owner: string }[] = [];
  uploads: Upload[] = [];
  /** The bucket: each object's content is the time it was written, so an overwrite shows. */
  bucket = new Map<string, number>();
  frozen = new Map<string, string>();
  /** Sessions Stripe has told us were paid. */
  settled = new Set<string>();
  reached = { savedAfterClose: 0, discardsOfShown: 0, sweptPhotos: 0 };
  storage: AssetStorage = {
    presignUpload: async (key, { expiresIn = 600 }) => (this.uploads.push({ key, cardId: key.split("/")[1]!, until: this.now + expiresIn * 1000 }), key),
    presignRead: async (key) => `http://bucket.test/${key}`,
    headAsset: async (key) => (this.bucket.has(key) ? { bytes: 1, contentType: "image/png" } : null),
    deleteAsset: async (key) => void this.bucket.delete(key),
  };
  get deps() {
    return { db: ctx.db, storage: this.storage, now: new Date(this.now) };
  }

  constructor() {
    // Stripe remembers a refund, and the session says so.
    this.gateway.refundPayment = async (paymentIntentId, key) => {
      this.gateway.refunds.push({ paymentIntentId, key });
      [...this.gateway.sessions.values()].find((s) => s.paymentIntentId === paymentIntentId)!.fullyRefunded = true;
    };
  }

  /** What is in a card, photos' contents included. */
  async contents(id: string) {
    const { spec } = await ctx.db.card.findUniqueOrThrow({ where: { id } });
    return JSON.stringify([spec, collageKeys(parseCardSpec(spec)).map((k) => this.bucket.get(k))]);
  }

  async check(did: string) {
    for (const { id, slug, owner } of this.cards) {
      const row = await ctx.db.card.findUniqueOrThrow({ where: { id }, include: { orders: true } });
      const paid = row.orders.filter((o) => o.status === "paid");
      const stranger = this.users.find((u) => u !== owner)!;
      const at = `after ${did}`;
      expect(paid.length, `M2 ${at}`).toBeLessThanOrEqual(1);
      expect(row.slug, `S3 ${at}`).toBe(slug);
      const keys = collageKeys(parseCardSpec(row.spec));
      for (const key of keys) expect(this.bucket.has(key), `S4 ${at}: ${key}`).toBe(true);
      expect((await getLiveCard(ctx.db, slug)) !== null, `P1 ${at}: live`).toBe(paid.length === 1);
      expect(await getOwnedCard(ctx.db, stranger, id), `P1 ${at}: a stranger's read`).toBeNull();
      for (const key of keys) for (const who of [stranger, null]) expect((await assetReadUrl(this.deps, who, `/assets/${key}`)) !== null, `P2 ${at}`).toBe(paid.length === 1);
      const closed = paid[0] !== undefined && this.now >= paid[0].editableUntil!.getTime();
      if (!closed) this.frozen.delete(id);
      else {
        const contents = await this.contents(id);
        expect(contents, `S2 ${at}`).toBe(this.frozen.get(id) ?? contents);
        this.frozen.set(id, contents);
      }
    }
    for (const [id, s] of this.gateway.sessions) {
      const order = await ctx.db.order.findUniqueOrThrow({ where: { stripeSessionId: id } });
      if (order.status === "paid") expect(s.fullyRefunded, `M5 after ${did}: a refunded payment holds a live card`).toBe(false);
      if (order.status === "refunded") expect(s.fullyRefunded, `M1 after ${did}: marked refunded, money kept`).toBe(true);
      if (this.settled.has(id)) expect(["paid", "refunded"], `M1 after ${did}`).toContain(order.status);
    }
    for (const owner of this.users) {
      const used = await ctx.db.card.aggregate({ where: { ownerId: owner }, _sum: { uploadedKb: true } });
      const live = await ctx.db.order.count({ where: { card: { ownerId: owner }, status: "paid" } });
      if (live === 0 && did.startsWith("upload")) expect(used._sum.uploadedKb ?? 0, `P5 after ${did}`).toBeLessThanOrEqual(((1 + this.cards.length) * assetPolicy.accountUploadBytes) / 1024);
    }
  }

  /** M1 and M5, once Stripe has delivered everything: each payment is the live card or was returned. */
  async settleUp() {
    for (const [id, s] of this.gateway.sessions) {
      if (!s.paid) continue;
      await fulfill({ db: ctx.db, gateway: this.gateway, log: quiet }, id);
      const order = await ctx.db.order.findUnique({ where: { stripeSessionId: id } });
      expect(order, "M1: a paid session has its order").not.toBeNull();
      expect(order!.status === "paid" ? !s.fullyRefunded : s.fullyRefunded, `M1/M5: order ${order!.status}, refunded ${s.fullyRefunded}`).toBe(true);
    }
  }
}

const pick = <T,>(list: readonly T[], n: number): T | undefined => (list.length ? list[n % list.length] : undefined);
const step = fc.record({
  do: fc.constantFrom("create", "save", "save", "upload", "upload", "land", "land", "discard", "checkout", "checkout", "pay", "pay", "settle", "settle", "refund", "expire", "wait", "waitDays", "sweep"),
  a: fc.nat(30),
  b: fc.nat(30),
  own: fc.integer({ min: 0, max: 9 }).map((n) => n > 1), // mostly the owner, sometimes someone else
});
type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;

async function act(life: Life, s: Step): Promise<void> {
  const card = pick(life.cards, s.a);
  const user = card && (s.own ? card.owner : life.users.find((u) => u !== card.owner)!);
  const session = pick([...life.gateway.sessions.keys()], s.b);
  const facts = session ? life.gateway.sessions.get(session)! : undefined;
  switch (s.do) {
    case "create": {
      const owner = pick(life.users, s.a)!;
      if (life.cards.length < 3) life.cards.push({ ...(await createDraft(ctx.db, owner, demoSpec())), owner });
      return;
    }
    case "save": {
      if (!card || !user) return;
      const keys = life.uploads.filter((u) => u.cardId === card.id || s.b === 7).map((u) => u.key).filter((_, i) => (s.b >> i % 5) & 1);
      const reward = keys.length ? { kind: "collage", items: keys.slice(0, 24).map((k) => ({ src: `/assets/${k}`, alt: "" })) } : demoSpec().reward;
      const spec = CardSpec.parse({ ...demoSpec(), recipient: { name: `N${s.b}`, age: null }, reward });
      const paid = await ctx.db.order.findFirst({ where: { cardId: card.id, status: "paid" } });
      if (paid && user === card.owner && life.now >= paid.editableUntil!.getTime()) life.reached.savedAfterClose++;
      // A letter shows no photo, so it goes straight to `saveSpec`, which must hold the laws without this check in front.
      if (keys.length && (await checkSpecAssets(life.deps, user, card.id, spec))) return;
      await saveSpec(ctx.db, { cardId: card.id, ownerId: user, spec, now: new Date(life.now) });
      return;
    }
    case "upload":
      if (card && user) await issueUpload(life.deps, user, card.id, { contentType: "image/png", bytes: 1 + s.b * 100_000 });
      return;
    case "land": {
      const u = pick(life.uploads, s.b); // the browser PUTs, now or again, while the URL is good
      if (u && life.now < u.until && !(await ctx.db.card.findUniqueOrThrow({ where: { id: u.cardId } })).discardedKeys.includes(u.key)) life.bucket.set(u.key, life.now + s.a);
      return;
    }
    case "discard": {
      if (!card || !user) return;
      const shown = collageKeys(parseCardSpec((await ctx.db.card.findUniqueOrThrow({ where: { id: card.id } })).spec));
      const key = s.b % 2 ? pick(shown, s.b) : pick(life.uploads, s.b)?.key; // half the time, one the card shows
      if (!key) return;
      if (shown.includes(key) && user === card.owner) life.reached.discardsOfShown++;
      await discardAsset(life.deps, user, card.id, key.split("/")[2]!);
      return;
    }
    case "checkout":
      if (card && user) await startCheckout({ db: ctx.db, gateway: life.gateway, log: quiet }, { userId: user, email: "x@example.test", cardId: card.id, origin: "http://app.test", country: s.b % 2 ? "CA" : null });
      return;
    case "pay":
      if (session && facts!.status === "open") life.gateway.pay(session, new Date(life.now));
      return;
    case "settle":
      if (!session) return;
      await fulfill({ db: ctx.db, gateway: life.gateway, log: quiet }, session);
      if (facts!.paid) life.settled.add(session);
      return;
    case "refund": {
      if (!facts?.paymentIntentId) return;
      facts.fullyRefunded = true;
      const order = await findOrderByPaymentIntent(ctx.db, facts.paymentIntentId);
      if (order) await markOrderRefunded(ctx.db, order.stripeSessionId);
      return;
    }
    case "expire":
      if (session && facts!.status === "open") {
        facts!.status = "expired";
        await markOrderExpired(ctx.db, session);
      }
      return;
    case "sweep": {
      // The cleanup, told that every card was last touched long ago. It must leave a card with any payment alone.
      if (!card) return;
      const orders = await ctx.db.order.findMany({ where: { cardId: card.id } });
      const kept = orders.some((o) => o.status !== "expired") ? await life.contents(card.id) : null;
      const mine = () => [...life.bucket.keys()].filter((k) => k.startsWith(`cards/${card.id}/`));
      const had = mine().length;
      const swept = await clearStalePhotos(ctx.db, { cardId: card.id, cutoff: new Date(Date.now() + 1000), reward: defaultLetter() }, { list: async () => mine(), deleteAll: async () => mine().forEach((k) => life.bucket.delete(k)) });
      if (kept !== null) expect([swept, await life.contents(card.id), mine().length], "the cleanup touched a card with a payment").toEqual([false, kept, had]);
      if (swept) life.reached.sweptPhotos += had;
      return;
    }
    case "wait":
      life.now += (1 + s.a) * 20_000;
      return;
    case "waitDays":
      life.now += s.b % 3 === 0 ? 7 * DAY - 300_000 : (1 + (s.a % 8)) * DAY;
  }
}

/** Where a life begins. Random steps alone seldom get as far as a paid card with a photo. */
const OPENINGS: Record<string, Step[]> = {
  draft: [],
  photo: (["upload", "land", "save"] as const).map((d) => ({ do: d, a: 0, b: 1, own: true })),
  paid: (["upload", "land", "save", "checkout", "pay", "settle"] as const).map((d) => ({ do: d, a: 0, b: 1, own: true })),
  closed: (["upload", "land", "save", "checkout", "pay", "settle", "waitDays"] as const).map((d) => ({ do: d, a: d === "waitDays" ? 7 : 0, b: 1, own: true })), // eight days on
};

test(`${RUNS} random lives keep every law after every step`, async () => {
  let steps = 0;
  const seen: Record<string, number> = {};
  await fc.assert(
    fc.asyncProperty(fc.constantFrom(...Object.keys(OPENINGS)), fc.array(step, { minLength: 10, maxLength: 40 }), async (opening, script) => {
      const life = new Life();
      life.users = [(await makeUser(ctx.db)).id, (await makeUser(ctx.db)).id];
      life.cards.push({ ...(await createDraft(ctx.db, life.users[0]!, demoSpec())), owner: life.users[0]! });
      for (const s of [...OPENINGS[opening]!, ...script]) {
        await act(life, s);
        steps++;
        await life.check(`${s.do} ${s.a} ${s.b}${s.own ? "" : " by someone else"}`);
      }
      await life.settleUp();
      for (const o of await ctx.db.order.findMany({ where: { userId: { in: life.users } } })) seen[o.status] = (seen[o.status] ?? 0) + 1;
      seen.frozen = (seen.frozen ?? 0) + life.frozen.size;
      seen.photos = (seen.photos ?? 0) + life.bucket.size;
      for (const [what, n] of Object.entries(life.reached)) seen[what] = (seen[what] ?? 0) + n;
    }),
    { numRuns: RUNS, ...(process.env.LAWS_SEED ? { seed: Number(process.env.LAWS_SEED) } : {}) },
  );
  console.log(`  ${steps} steps, ended with ${JSON.stringify(seen)}`);
  if (RUNS >= 100) for (const state of ["paid", "refunded", "expired", "frozen", "photos", "savedAfterClose", "discardsOfShown", "sweptPhotos"]) expect(seen[state], `the lives reached "${state}"`).toBeGreaterThan(0);
}, 3_600_000);
