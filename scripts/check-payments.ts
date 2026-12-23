// Compare the last days of Stripe's payments with our orders. Read-only. Run it once a day.
//   bun run check:payments [days, 3 by default]
// It prints one JSON line per mismatch and exits 1 if there is any, so whatever schedules it can raise the alarm.
import { createDb, withQueryTimeout } from "../packages/db/src";
import { auditPayments } from "../apps/web/lib/audit";
import { logEvent } from "../apps/web/lib/log";
import { createStripeClient, listSessions, readStripeEnv } from "../apps/web/lib/stripe";

const days = Number(process.argv[2] ?? 3);
const { secretKey, apiBase } = readStripeEnv();
if (!process.env.DATABASE_URL || !secretKey || !(days > 0)) throw new Error("needs DATABASE_URL, STRIPE_SECRET_KEY and a number of days above 0");

const db = createDb(withQueryTimeout(process.env.DATABASE_URL));
const since = new Date(Date.now() - days * 86_400_000);
const { checked, mismatches } = await auditPayments(db, listSessions(createStripeClient(secretKey, apiBase), since), since);
for (const m of mismatches) logEvent({ evt: "payment_mismatch", ...m });
logEvent({ evt: "payment_check", days, checked, mismatches: mismatches.length });
await db.$disconnect();
process.exit(mismatches.length ? 1 : 0);
