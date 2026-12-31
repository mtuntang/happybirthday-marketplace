// Delete the photos of cards that were never paid and that nobody touched for 90 days (lib/cleanup.ts),
// and the files of cards that no longer exist (lib/orphans.ts).
//   bun run clean:photos              only lists what would go
//   bun run clean:photos --delete     deletes it, for good
import { createDb, withQueryTimeout } from "../packages/db/src";
import { createStorage, storageConfigFromEnv } from "../packages/storage/src";
import { cleanUp } from "../apps/web/lib/cleanup";
import { logEvent } from "../apps/web/lib/log";
import { sweepOrphanFiles } from "../apps/web/lib/orphans";

if (!process.env.DATABASE_URL) throw new Error("needs DATABASE_URL");
const dryRun = !process.argv.includes("--delete");
const db = createDb(withQueryTimeout(process.env.DATABASE_URL));
const storage = createStorage(storageConfigFromEnv());
const total = await cleanUp({ db, storage, now: new Date() }, { dryRun });
logEvent({ evt: "photo_cleanup_done", dryRun, ...total });
const orphans = await sweepOrphanFiles({ db, storage, now: new Date() }, { dryRun });
logEvent({ evt: "orphan_sweep_done", dryRun, ...orphans });
await db.$disconnect();
process.exit(total.failed || orphans.failed ? 1 : 0);
