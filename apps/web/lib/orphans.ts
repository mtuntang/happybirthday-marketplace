import { isCardPrefix } from "@hbm/spec";
import type { Storage } from "@hbm/storage";
import type { PrismaClient } from "@hbm/db";
import { deleteCardFiles } from "./card-files";
import { logEvent, type Logger } from "./log";

/**
 * How old the newest file of a card with no card row must be before the sweep takes it. An upload URL lives 10 minutes, and a
 * copy of a card writes its files before its row, so a folder that is younger than this may still belong to something on its way.
 */
export const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000;
const ASK_AT_A_TIME = 500;

export type SweepDeps = { db: PrismaClient; storage: Pick<Storage, "listCardFolders" | "deleteAssets">; now: Date; log?: Logger };

/**
 * Delete the files of cards that no longer exist. Deleting a draft takes its files, but an upload that was already on its way
 * (its URL was issued before the delete) can still land after it, and a copy that stopped half way leaves files with no card.
 * With `dryRun` it only counts. One folder that fails does not stop the others.
 */
export async function sweepOrphanFiles({ db, storage, now, log = logEvent }: SweepDeps, { dryRun }: { dryRun: boolean }): Promise<{ folders: number; failed: number }> {
  const old = (await storage.listCardFolders()).filter((f) => isCardPrefix(f.prefix) && now.getTime() - f.newest.getTime() >= ORPHAN_MIN_AGE_MS);
  const idOf = (prefix: string) => prefix.split("/")[1] as string;
  const total = { folders: 0, failed: 0 };
  for (let i = 0; i < old.length; i += ASK_AT_A_TIME) {
    const batch = old.slice(i, i + ASK_AT_A_TIME);
    const known = new Set((await db.card.findMany({ where: { id: { in: batch.map((f) => idOf(f.prefix)) } }, select: { id: true } })).map((c) => c.id));
    for (const { prefix } of batch.filter((f) => !known.has(idOf(f.prefix)))) {
      try {
        if (!dryRun) await deleteCardFiles(storage, idOf(prefix));
        total.folders++;
        log({ evt: "orphan_files", cardId: idOf(prefix), dryRun });
      } catch (error) {
        total.failed++;
        log({ evt: "orphan_files", cardId: idOf(prefix), outcome: "error", error: error instanceof Error ? error.name : "unknown" });
      }
    }
  }
  return total;
}
