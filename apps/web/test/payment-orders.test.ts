// Every order in which payment events can meet. Two payments for one card, and everything that can touch them: the
// webhook, the success page, a refund and an expiry. The scheduler below lets one database or Stripe call through at a
// time, so it can try each possible interleaving of the real code against the real database, and a crash after each call.
import { describe, expect, test } from "bun:test";
import { findOrderByPaymentIntent, getLiveCard, markOrderExpired, markOrderRefunded, type Db } from "@hbm/db";
import { fulfill } from "../lib/fulfill";
import { FakeGateway, buy, useTestDb } from "./support";

const ctx = useTestDb();
const quiet = () => {};
const TIMEOUT_MS = 1_800_000;
/** A crash before each call multiplies the orders. CI tries the two smallest pairs that way, and `LAWS_FULL=1` all of them (minutes). */
const FULL = Boolean(process.env.LAWS_FULL);

/** Stripe as it is: a refund is made once however often it is asked for, and the session says so afterwards. */
class Processor extends FakeGateway {
  refundsMade = new Map<string, number>();
  override async refundPayment(intent: string, key: string) {
    await super.refundPayment(intent, key);
    this.refundAtStripe(intent);
  }
  refundAtStripe(intent: string) {
    const session = [...this.sessions.values()].find((s) => s.paymentIntentId === intent)!;
    if (session.fullyRefunded) return; // Stripe: charge_already_refunded
    session.fullyRefunded = true;
    this.refundsMade.set(intent, (this.refundsMade.get(intent) ?? 0) + 1);
  }
}

type World = { gateway: Processor; cardId: string; slug: string; a: string; b: string };
type Actor = (db: Db, w: World, gateway: Processor) => Promise<unknown>;

async function world(): Promise<World> {
  const gateway = new Processor();
  const first = await buy(ctx.db, gateway);
  const second = await buy(ctx.db, gateway, { id: first.cardId, ownerId: first.owner.id });
  gateway.pay(first.sessionId);
  gateway.pay(second.sessionId);
  const { slug } = await ctx.db.card.findUniqueOrThrow({ where: { id: first.cardId } });
  return { gateway, cardId: first.cardId, slug, a: first.sessionId, b: second.sessionId };
}

const intentOf = (w: World, which: "a" | "b") => w.gateway.sessions.get(w[which])!.paymentIntentId!;
const settle = (which: "a" | "b"): Actor => (db, w, gateway) => fulfill({ db, gateway, log: quiet }, w[which]);
const refundEvent = (which: "a" | "b"): Actor => async (db, w) => {
  const order = await findOrderByPaymentIntent(db, intentOf(w, which));
  if (order) await markOrderRefunded(db, order.stripeSessionId);
};
/** Someone refunds the payment in Stripe's dashboard, and then Stripe tells us. */
const refund = (which: "a" | "b"): Actor => async (db, w, gateway) => {
  await gateway.refundPayment(intentOf(w, which), "dashboard");
  await refundEvent(which)(db, w, gateway);
};
const expire = (which: "a" | "b"): Actor => (db, w) => markOrderExpired(db, w[which]);

/** M1, M2 and M5, once every event has been delivered: each payment is either the live card or returned in full, never both. */
async function check(w: World, how: string) {
  const orders = await ctx.db.order.findMany({ where: { cardId: w.cardId } });
  const paid = orders.filter((o) => o.status === "paid");
  expect(paid.length, `${how}: paid orders`).toBeLessThanOrEqual(1);
  for (const o of orders) {
    const session = w.gateway.sessions.get(o.stripeSessionId)!;
    expect(o.status === "paid" ? !session.fullyRefunded : session.fullyRefunded, `${how}: order is ${o.status}, refunded at Stripe: ${session.fullyRefunded}`).toBe(true);
  }
  expect((await getLiveCard(ctx.db, w.slug)) !== null, `${how}: live`).toBe(paid.length === 1);
  for (const [intent, n] of w.gateway.refundsMade) expect(n, `${how}: refunds of ${intent}`).toBe(1);
}

/** Stripe repeats an event until it is answered with a 2xx, so after a crash everything is delivered again. */
async function redeliver(w: World) {
  for (const which of ["a", "b"] as const) {
    await settle(which)(ctx.db, w, w.gateway);
    if (w.gateway.sessions.get(w[which])!.fullyRefunded) await refundEvent(which)(ctx.db, w, w.gateway);
  }
}

class Crash extends Error {}
/** Stop `actor` just before its `call`-th call. `hit` is set when it got that far. */
type Fault = { actor: number; call: number; hit?: boolean };

/** `target` with every function call held until `turn` lets it through. */
const gated = <T extends object>(target: T, turn: () => Promise<void>, nested: readonly string[] = []): T =>
  new Proxy(target, {
    get(_, name) {
      const member = Reflect.get(target, name);
      if (nested.includes(String(name))) return gated(member as object, turn);
      if (typeof member !== "function") return member;
      return async (...args: unknown[]) => {
        await turn();
        return (member as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });

/**
 * Run `actors` at once, one call at a time, in the order `choices` names. Returns how many could run at each point, which
 * is what the search needs to find the next order.
 */
async function run(w: World, actors: readonly Actor[], choices: readonly number[], crash?: Fault): Promise<number[]> {
  type Slot = { release: (() => void) | null; done: boolean };
  const slots: Slot[] = actors.map(() => ({ release: null, done: false }));
  let wake = () => {};
  const failures: unknown[] = [];
  actors.forEach((actor, i) => {
    let calls = 0;
    const turn = async () => {
      await new Promise<void>((resolve) => {
        slots[i]!.release = resolve;
        wake();
      });
      if (crash?.actor === i && calls++ === crash.call) {
        crash.hit = true;
        throw new Crash();
      }
    };
    actor(gated(ctx.db as unknown as object, turn, ["order", "card"]) as unknown as Db, w, gated(w.gateway, turn))
      .catch((e) => void (e instanceof Crash || failures.push(e)))
      .finally(() => {
        slots[i]!.done = true;
        wake();
      });
  });
  const settled = async () => {
    while (!slots.every((s) => s.done || s.release)) await new Promise<void>((resolve) => (wake = resolve));
  };
  const widths: number[] = [];
  for (let step = 0; ; step++) {
    await settled();
    const ready = slots.filter((s) => !s.done);
    if (ready.length === 0) break;
    widths.push(ready.length);
    const slot = ready[choices[step] ?? 0]!;
    const go = slot.release!;
    slot.release = null;
    go();
  }
  if (failures.length) throw failures[0];
  return widths;
}

/** Every order of the calls of `actors`: take the last point with an untried choice, and change that. */
async function everyOrder(actors: readonly Actor[], before: Actor[], visit: (w: World, how: string) => Promise<void>, crash?: Fault) {
  let choices: number[] = [];
  let runs = 0;
  for (;;) {
    const w = await world();
    for (const actor of before) await actor(ctx.db, w, w.gateway);
    const widths = await run(w, actors, choices, crash);
    runs++;
    const taken = widths.map((_, i) => choices[i] ?? 0);
    await visit(w, `order ${taken.join("")}${crash ? `, actor ${crash.actor} crashes at call ${crash.call}` : ""}`);
    let i = taken.length - 1;
    while (i >= 0 && taken[i]! + 1 >= widths[i]!) i--;
    if (i < 0) return runs;
    choices = [...taken.slice(0, i), taken[i]! + 1];
  }
}

const PAIRS: [string, Actor[], Actor[]][] = [
  ["the webhook and the success page settle one payment", [settle("a"), settle("a")], []],
  ["two payments for one card settle", [settle("a"), settle("b")], []],
  ["a payment settles as it is refunded", [settle("a"), refund("a")], []],
  ["a payment settles as its order expires", [settle("a"), expire("a")], []],
  ["the second payment settles as the first is refunded", [settle("b"), refund("a")], [settle("a")]],
  ["a payment on an expired order settles twice", [settle("a"), settle("a")], [expire("a")]],
];

describe("every interleaving, call by call", () => {
  test.each(PAIRS)("%s", async (_, actors, before) => {
    const runs = await everyOrder(actors, before, async (w, how) => {
      await redeliver(w);
      await check(w, how);
    });
    expect(runs).toBeGreaterThan(1);
    console.log(`  ${runs} orders`);
  }, TIMEOUT_MS);

  test.each(PAIRS.filter(([name]) => FULL || /as it is refunded|as its order expires/.test(name)))("%s, with a crash before any one call", async (_, actors, before) => {
    let runs = 0;
    for (const actor of [0, 1]) {
      for (let call = 0; ; call++) {
        const crash: Fault = { actor, call };
        runs += await everyOrder(actors, before, async (w, how) => {
          await redeliver(w);
          await check(w, how);
        }, crash);
        if (!crash.hit) break; // no order has that many calls
      }
    }
    console.log(`  ${runs} orders with a crash`);
  }, TIMEOUT_MS);
});

test("every order of whole events: each settles twice, one is refunded, both expire", async () => {
  const events: [string, Actor][] = [["settle a", settle("a")], ["settle b", settle("b")], ["settle a", settle("a")], ["settle b", settle("b")], ["refund a", refund("a")], ["expire a", expire("a")], ["expire b", expire("b")]];
  const orders = new Map<string, Actor[]>();
  const walk = (left: [string, Actor][], names: string[], actors: Actor[]) => {
    if (!left.length) return void orders.set(names.join(", "), actors);
    left.forEach(([name, actor], i) => walk(left.toSpliced(i, 1), [...names, name], [...actors, actor]));
  };
  walk(events, [], []);
  expect(orders.size).toBe(1260);
  const queue = [...orders];
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      for (let next = queue.pop(); next; next = queue.pop()) {
        const [how, actors] = next;
        const w = await world();
        for (const actor of actors) await actor(ctx.db, w, w.gateway);
        await redeliver(w);
        await check(w, how);
      }
    }),
  );
}, TIMEOUT_MS);
