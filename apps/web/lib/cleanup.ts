import { clearStalePhotos, findStaleCards, type PrismaClient } from "@hbm/db";
import { cardPrefix } from "@hbm/spec";
import type { Storage } from "@hbm/storage";
import { defaultLetter } from "../app/design/draft";
import { deleteCardFiles } from "./card-files";
import { logEvent, type Logger } from "./log";

/** How long a card that was never paid keeps its photos after it was last touched. */
export const KEEP_UNPAID_PHOTOS_DAYS = 90;
const DAY_MS = 86_400_000;

export type CleanupDeps = { db: PrismaClient; storage: Pick<Storage, "listAssets" | "deleteAssets">; now: Date; log?: Logger };

/**
 * Delete the photos of unpaid cards nobody touched for 90 days, and forget old rate-limit counts. The card stays, with the
 * builder's starter letter in place of the photos. One card that fails does not stop the rest. With `dryRun` it only reports.
 */
export async function cleanUp({ db, storage, now, log = logEvent }: CleanupDeps, { dryRun }: { dryRun: boolean }): Promise<{ cards: number; kb: number; failed: number }> {
  const cutoff = new Date(now.getTime() - KEEP_UNPAID_PHOTOS_DAYS * DAY_MS);
  const total = { cards: 0, kb: 0, failed: 0 };
  for (const { id, uploadedKb } of await findStaleCards(db, cutoff)) {
    try {
      const prefix = cardPrefix(id);
      const done = dryRun || (await clearStalePhotos(db, { cardId: id, cutoff, reward: defaultLetter() }, { list: () => storage.listAssets(prefix), deleteAll: () => deleteCardFiles(storage, id) }));
      if (!done) continue;
      total.cards++;
      total.kb += uploadedKb;
      log({ evt: "photo_cleanup", cardId: id, kb: uploadedKb, dryRun });
    } catch (error) {
      total.failed++;
      log({ evt: "photo_cleanup", cardId: id, outcome: "error", error: error instanceof Error ? error.name : "unknown" });
    }
  }
  if (!dryRun) await db.throttle.deleteMany({ where: { windowStart: { lt: BigInt(now.getTime() - DAY_MS) } } });
  return total;
}
