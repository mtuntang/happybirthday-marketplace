// Test-only seeding for the e2e suite. It goes straight to the database through @hbm/db, because
// the app must never expose a route that marks a card paid without Stripe. Specs that test payment
// itself use the fake Stripe instead (tests/builder/checkout.spec.ts).
//
//   bun scripts/e2e-seed.ts pay <cardId> [daysAgo]   a paid order, paid `daysAgo` days ago (default 0)
//   bun scripts/e2e-seed.ts refund <cardId>          refund the card's paid order
//   bun scripts/e2e-seed.ts legacy <cardId>          drop `message.line` from the stored spec, as in a card saved before it existed
//   bun scripts/e2e-seed.ts corrupt <cardId>         store a spec no version of the app can read
//   bun scripts/e2e-seed.ts damage <cardId> <part>   break one part of the stored spec, as an update that no longer takes it would (see DAMAGE)
//
// `pay 8` gives an edit window that closed a day ago. Prints one JSON line.
import { createDb, createPendingOrder, markOrderPaid, markOrderRefunded } from "../packages/db/src";
import { e2eDatabaseUrl } from "./e2e-env";

const DAY = 86_400_000;
const [command, cardId, daysAgo = "0"] = process.argv.slice(2); // for `damage`, the third word is the part
if (!command || !cardId) throw new Error("usage: e2e-seed.ts pay <cardId> [daysAgo] | refund <cardId> | legacy <cardId> | corrupt <cardId>");

/** What a stored card looks like when one part no longer passes: each edit is a value the schema refuses today. */
const DAMAGE: Record<string, (spec: any) => void> = {
  look: (s) => (s.scenery = "retired-place"),
  name: (s) => (s.recipient.name = ["Mia"]),
  age: (s) => (s.recipient.age = 500),
  message: (s) => (s.message.from = "x".repeat(30)),
  password: (s) => (s.lock.password = { match: "exact", hint: "a hint", hash: "not-a-number" }),
  letter: (s) => (s.reward.paragraphs[0] = "x".repeat(600)),
  photos: (s) => (s.reward.items[0].src = "https://example.test/a.png"),
  whole: (s) => (s.v = 99),
};

const db = createDb(e2eDatabaseUrl());
try {
  if (command === "pay") {
    const card = await db.card.findUniqueOrThrow({ where: { id: cardId }, select: { ownerId: true } });
    const stripeSessionId = `cs_e2e_${crypto.randomUUID()}`;
    const order = await createPendingOrder(db, { cardId, userId: card.ownerId, stripeSessionId, amountCents: 500, currency: "cad" });
    if (!order.ok) throw new Error(`card ${cardId} is already live`);
    const paidAt = new Date(Date.now() - Number(daysAgo) * DAY);
    const { changed } = await markOrderPaid(db, { stripeSessionId, paidAt, receiptUrl: null });
    if (!changed) throw new Error("markOrderPaid changed nothing");
    console.log(JSON.stringify({ stripeSessionId, paidAt }));
  } else if (command === "refund") {
    const paid = await db.order.findFirstOrThrow({ where: { cardId, status: "paid" }, select: { stripeSessionId: true } });
    const { changed } = await markOrderRefunded(db, paid.stripeSessionId);
    if (!changed) throw new Error("markOrderRefunded changed nothing");
    console.log(JSON.stringify({ stripeSessionId: paid.stripeSessionId }));
  } else if (command === "legacy") {
    const { spec } = await db.card.findUniqueOrThrow({ where: { id: cardId }, select: { spec: true } });
    const { line: _, ...message } = (spec as { message: Record<string, unknown> }).message;
    await db.card.update({ where: { id: cardId }, data: { spec: JSON.parse(JSON.stringify({ ...(spec as object), message })) } }); // JSON.parse gives `any`, which Prisma takes as JSON
    console.log(JSON.stringify({ message }));
  } else if (command === "corrupt") {
    await db.card.update({ where: { id: cardId }, data: { spec: { v: 99 } } });
    console.log(JSON.stringify({ cardId }));
  } else if (command === "damage") {
    const part = DAMAGE[daysAgo];
    if (!part) throw new Error(`unknown part ${daysAgo}: ${Object.keys(DAMAGE).join(", ")}`);
    const { spec } = await db.card.findUniqueOrThrow({ where: { id: cardId }, select: { spec: true } });
    const broken = JSON.parse(JSON.stringify(spec));
    part(broken);
    await db.card.update({ where: { id: cardId }, data: { spec: broken } });
    console.log(JSON.stringify({ cardId, part: daysAgo }));
  } else {
    throw new Error(`unknown command ${command}`);
  }
} finally {
  await db.$disconnect();
}
