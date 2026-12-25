// Delete the photos of cards that were never paid and that nobody touched for 90 days (lib/cleanup.ts).
//   bun run clean:photos              only lists what would go
//   bun run clean:photos --delete     deletes it, for good
import { createDb, withQueryTimeout } from "../packages/db/src";
import { createStorage, storageConfigFromEnv } from "../packages/storage/src";
import { cleanUp } from "../apps/web/lib/cleanup";
import { logEvent } from "../apps/web/lib/log";

if (!process.env.DATABASE_URL) throw new Error("needs DATABASE_URL");
const dryRun = !process.argv.includes("--delete");
const db = createDb(withQueryTimeout(process.env.DATABASE_URL));
const total = await cleanUp({ db, storage: createStorage(storageConfigFromEnv()), now: new Date() }, { dryRun });
logEvent({ evt: "photo_cleanup_done", dryRun, ...total });
await db.$disconnect();
process.exit(total.failed ? 1 : 0);
