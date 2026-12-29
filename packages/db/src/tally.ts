import type { Db } from "./client";

/** What a card's page counts. `opened`: the page ran. `finished`: the reward opened. `make_tapped`: the "Make a card" link was used. */
export const TALLY_EVENTS = ["opened", "finished", "make_tapped"] as const;
export type TallyEvent = (typeof TALLY_EVENTS)[number];

/** Add one to today's count. Only the day and the event are stored, so nobody can read who opened what. */
export async function addTally(db: Db, event: TallyEvent, now: Date = new Date()): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  await db.$executeRaw`
    INSERT INTO "Tally" AS t ("day", "event", "count") VALUES (${day}::date, ${event}, 1)
    ON CONFLICT ("day", "event") DO UPDATE SET "count" = t."count" + 1`;
}

export type Outreach = Record<TallyEvent, number> & { bought: number; madeFromCard: number; boughtFromCard: number };

/** Word of mouth since `since`: cards sold and opened, and what came of the "Make a card" link. A refunded card is not sold. */
export async function outreachSince(db: Db, since: Date): Promise<Outreach> {
  const paid = { status: "paid" as const, paidAt: { gte: since } };
  const [tallies, bought, madeFromCard, boughtFromCard] = await Promise.all([
    db.tally.groupBy({ by: ["event"], where: { day: { gte: new Date(since.toISOString().slice(0, 10)) } }, _sum: { count: true } }),
    db.order.count({ where: paid }),
    db.card.count({ where: { viaCard: true, createdAt: { gte: since } } }),
    db.order.count({ where: { ...paid, card: { viaCard: true } } }),
  ]);
  const total = (event: TallyEvent) => tallies.find((t) => t.event === event)?._sum.count ?? 0;
  return { bought, opened: total("opened"), finished: total("finished"), make_tapped: total("make_tapped"), madeFromCard, boughtFromCard };
}
