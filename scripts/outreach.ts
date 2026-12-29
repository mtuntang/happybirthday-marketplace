// Does word of mouth work? Counts for the last days. Read-only.
//   bun run outreach [days, 30 by default]
import { createDb, outreachSince, withQueryTimeout } from "../packages/db/src";

const days = Number(process.argv[2] ?? 30);
if (!process.env.DATABASE_URL || !(days > 0)) throw new Error("needs DATABASE_URL and a number of days above 0");
const db = createDb(withQueryTimeout(process.env.DATABASE_URL));
const n = await outreachSince(db, new Date(Date.now() - days * 86_400_000));
await db.$disconnect();
console.log(`Last ${days} days
  cards bought                        ${n.bought}
  cards opened (once per browser)     ${n.opened}   the buyer's own look counts too
  cards played to the reward          ${n.finished}
  "Make a card" taps                  ${n.make_tapped}
  cards saved after such a tap        ${n.madeFromCard}
  cards bought after such a tap       ${n.boughtFromCard}`);
