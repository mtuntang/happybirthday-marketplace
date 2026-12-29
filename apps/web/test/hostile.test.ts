// Input nobody would type, and a database, bucket or Stripe that stops answering.
import { afterAll, describe, expect, test } from "bun:test";
import { createDb, createDraft, getLiveCard, saveSpec, takeTurn, withQueryTimeout, type PrismaClient } from "@hbm/db";
import { CardSpec, newAssetKey, parseAssetPath, priceFor } from "@hbm/spec";
import { createStorage } from "@hbm/storage";
import * as fc from "fast-check";
import Stripe from "stripe";
import { readSpec } from "../lib/api";
import { injectSpec, jsonForScript } from "../lib/card-page";
import { fulfill } from "../lib/fulfill";
import { LIMITS, downloader, limited } from "../lib/limits";
import { createStripeClient, stripeGateway } from "../lib/stripe";
import { processWebhook } from "../lib/webhook";
import { FakeGateway, buy, demoSpec, makeUser, orderOf, useTestDb } from "./support";

const ctx = useTestDb();

/** Any string, with the nasty ones made common: control characters, half emoji, markup and template marks. */
const nasty = (max: number) =>
  fc
    .array(fc.oneof(fc.string({ unit: "binary", maxLength: 4 }), fc.constantFrom("\u0000", "\ud83d", "\udc00", "</script>", "<!--", "$&", "\u2028", "🎂", "é", "\\u0000")), { maxLength: 8 })
    .map((parts) => parts.join("").slice(0, max));

const request = (spec: unknown) => new Request("http://app.test/api/cards", { method: "POST", body: JSON.stringify(spec) });

describe("hostile input", () => {
  test("a card with any text is refused with a reason, or stored and read back exactly (S3) and inert in the page (P3)", async () => {
    const owner = await makeUser(ctx.db);
    let stored = 0;
    await fc.assert(
      fc.asyncProperty(nasty(240), nasty(24), nasty(500), nasty(40), async (body, from, paragraph, sign) => {
        const parsed = await readSpec(request({ ...demoSpec(), message: { body, from, line: "" }, reward: { kind: "letter", paragraphs: [paragraph], sign } }));
        if (!parsed.ok) return expect(parsed.failure.kind).toBe("invalid_spec");
        const { id } = await createDraft(ctx.db, owner.id, parsed.spec);
        const row = await ctx.db.card.findUniqueOrThrow({ where: { id } });
        expect(CardSpec.parse(row.spec)).toEqual(parsed.spec);
        const json = jsonForScript(parsed.spec);
        expect(json).not.toMatch(/[<>&\u2028\u2029]/);
        expect(JSON.parse(json)).toEqual(parsed.spec);
        const page = injectSpec('<head></head><script src="js/boot.js"></script>', parsed.spec, "https://cards.example");
        expect(page.match(/<\/?script/g)).toHaveLength(6); // the card, the counter and boot.js, opened and closed
        stored++;
      }),
      { numRuns: 1000 },
    );
    expect(stored).toBeGreaterThan(100);
  }, 120_000);

  test("any JSON at all is a refusal, never an exception", async () => {
    await fc.assert(fc.asyncProperty(fc.jsonValue(), async (value) => expect((await readSpec(request(value))).ok).toBe(false)), { numRuns: 1000 });
  });

  test("only an exact asset path is a photo (P2), and the price has two values whatever the country says (M3)", () => {
    const key = newAssetKey(crypto.randomUUID(), "image/png");
    fc.assert(fc.property(fc.string({ unit: "binary" }), fc.nat(120), (junk, at) => {
      const path = `/assets/${key}`;
      const bent = path.slice(0, at) + junk + path.slice(at);
      expect(parseAssetPath(bent)).toBe(bent === path ? key : null);
      expect(["800 cad", "700 usd"]).toContain(Object.values(priceFor(junk)).join(" "));
    }), { numRuns: 5000 });
  });
});

describe("limits", () => {
  test("50 requests at once take exactly the turns there are, and the next window opens on time", async () => {
    const now = new Date();
    const who = crypto.randomUUID();
    const rush = await Promise.all(Array.from({ length: 50 }, () => limited(ctx.db, "checkout", who, now)));
    expect(rush.filter((r) => r === null)).toHaveLength(LIMITS.checkout.max);
    expect(rush.find((r) => r !== null)).toEqual({ kind: "rate_limited", retryAfterSeconds: LIMITS.checkout.seconds });
    expect(await limited(ctx.db, "checkout", crypto.randomUUID(), now)).toBeNull(); // someone else is not held up
    expect(await limited(ctx.db, "checkout", who, new Date(now.getTime() + LIMITS.checkout.seconds * 1000 - 1))).not.toBeNull();
    expect(await limited(ctx.db, "checkout", who, new Date(now.getTime() + LIMITS.checkout.seconds * 1000))).toBeNull();
  });

  test("a visitor is their proxy-set address, hashed; with no such header, each card has its own count", () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "1.2.3.4" });
    const env = { TRUSTED_IP_HEADER: "cf-connecting-ip", BETTER_AUTH_SECRET: "s" };
    expect(downloader(headers, "card1", env)).toBe(downloader(headers, "card2", env));
    expect(downloader(headers, "card1", env)).not.toContain("203.0.113.9");
    expect(downloader(headers, "card1", {})).toBe("card-card1");
  });
});

describe("something stops answering", () => {
  const hung = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: () => new Promise<Response>(() => {}) });
  afterAll(() => void hung.stop(true));
  const url = `http://127.0.0.1:${hung.port}`;
  const took = async (work: () => PromiseLike<unknown>) => {
    const from = Date.now();
    const failed = await work().then(() => false, () => true);
    expect(failed).toBe(true);
    return Date.now() - from;
  };

  test("Stripe, the bucket and the database are each given up on in time", async () => {
    const storage = createStorage({ endpoint: url, region: "x", bucket: "b", accessKeyId: "k", secretAccessKey: "s" });
    const db = createDb(withQueryTimeout(process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm"));
    const [stripe, bucket, database] = await Promise.all([
      took(() => stripeGateway(createStripeClient("sk_test_x", url)).retrieveSession("cs_test_1")),
      took(() => storage.headAsset(newAssetKey(crypto.randomUUID(), "image/png"))),
      took(() => db.$queryRaw`SELECT 1 AS n FROM pg_sleep(20)`),
    ]);
    console.log(`  gave up after: Stripe ${stripe} ms, bucket ${bucket} ms, database ${database} ms`);
    expect(stripe).toBeLessThan(19_000); // two attempts of 8 s and the pause between them
    expect(bucket).toBeLessThan(11_500);
    expect(database).toBeLessThan(6_500);
    await db.$disconnect();
  }, 40_000);

  test("connections killed in the middle of the work leave nothing half done", async () => {
    const [{ schema }] = (await ctx.db.$queryRaw`SELECT current_schema() AS schema`) as [{ schema: string }];
    const url = new URL(process.env.DATABASE_URL ?? "postgresql://hbm:hbm@localhost:5432/hbm");
    const admin = createDb(url.toString());
    const tag = `victim_${crypto.randomUUID().slice(0, 8)}`; // the killer finds its victims by this name, and nothing else has it
    url.searchParams.set("schema", schema);
    url.searchParams.set("application_name", tag);
    let killing = true;
    let killed = 0;
    const killer = (async () => {
      while (killing) {
        killed += Number(await admin.$executeRaw`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ${tag}`);
        await Bun.sleep(20 + Math.random() * 60);
      }
    })();
    // Each try has a client of its own: a shared one keeps handing out a dead connection for up to 15 s (measured), and
    // disconnecting a shared one from several places at once can leave it unusable for good.
    const deadline = Date.now() + 60_000;
    const again = async <T,>(work: (db: PrismaClient) => Promise<T>): Promise<T> => {
      for (;;) {
        const db = createDb(url.toString());
        try {
          return await work(db);
        } catch (e) {
          if (Date.now() > deadline) throw e;
        } finally {
          await db.$disconnect().catch(() => {});
        }
      }
    };
    const gateway = new FakeGateway();
    const cards = await Promise.all(Array.from({ length: 15 }, async () => {
      const { sessionId, cardId, owner } = await again((db) => buy(db, gateway));
      gateway.pay(sessionId);
      await again((db) => fulfill({ db, gateway, log: () => {} }, sessionId));
      await again((db) => saveSpec(db, { cardId, ownerId: owner.id, spec: { ...demoSpec(), recipient: { name: "Kept", age: null } }, now: new Date() }));
      return { sessionId, cardId };
    }));
    killing = false;
    await killer;
    await admin.$disconnect();
    expect(killed).toBeGreaterThan(0);
    for (const { sessionId, cardId } of cards) {
      expect((await orderOf(ctx.db, sessionId)).status).toBe("paid");
      const { slug } = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
      expect((await getLiveCard(ctx.db, slug))?.recipient.name).toBe("Kept");
    }
    console.log(`  ${killed} connections killed`);
  }, 120_000);
});

test("the database itself refuses to move an order backwards (S1)", async () => {
  const { sessionId } = await buy(ctx.db, new FakeGateway());
  const to = (status: "pending" | "paid" | "expired" | "refunded") => ctx.db.order.update({ where: { stripeSessionId: sessionId }, data: { status, paidAt: new Date(), editableUntil: new Date() } });
  await to("paid");
  const refusal = (status: Parameters<typeof to>[0]) => to(status).then(() => "allowed", (e: Error) => /cannot go from \w+ to \w+/.exec(e.message)?.[0]);
  expect(await refusal("pending")).toBe("cannot go from paid to pending");
  expect(await refusal("expired")).toBe("cannot go from paid to expired");
  await to("refunded");
  for (const back of ["pending", "paid", "expired"] as const) expect(await refusal(back)).toBe(`cannot go from refunded to ${back}`);
});

test("a chargeback takes the card down only once it is lost", async () => {
  const gateway = new FakeGateway();
  const { sessionId, cardId } = await buy(ctx.db, gateway);
  const intent = gateway.pay(sessionId);
  await fulfill({ db: ctx.db, gateway, log: () => {} }, sessionId);
  const { slug } = await ctx.db.card.findUniqueOrThrow({ where: { id: cardId } });
  const send = async (type: string, status: string) => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object: { object: "dispute", status, payment_intent: intent } } });
    const signature = await new Stripe("sk_test_unused").webhooks.generateTestHeaderStringAsync({ payload, secret: "whsec_x" });
    const res = await processWebhook(new Request("http://app.test", { method: "POST", headers: { "stripe-signature": signature }, body: payload }), { db: ctx.db, gateway, webhookSecret: "whsec_x", log: () => {} });
    return ((await res.json()) as { outcome: string }).outcome;
  };
  expect(await send("charge.dispute.created", "needs_response")).toBe("ignored_event");
  expect(await send("charge.dispute.closed", "won")).toBe("dispute_not_lost");
  expect(await getLiveCard(ctx.db, slug)).not.toBeNull();
  expect(await send("charge.dispute.closed", "lost")).toBe("dispute_lost");
  expect(await getLiveCard(ctx.db, slug)).toBeNull();
  expect(await send("charge.dispute.closed", "lost")).toBe("unchanged");
});

test("takeTurn keeps two keys apart", async () => {
  expect(await takeTurn(ctx.db, "k1", { max: 1, seconds: 60 })).toEqual({ ok: true });
  expect((await takeTurn(ctx.db, "k1", { max: 1, seconds: 60 })).ok).toBe(false);
  expect(await takeTurn(ctx.db, "k2", { max: 1, seconds: 60 })).toEqual({ ok: true });
});
