import { createCopiedCard, type PrismaClient } from "@hbm/db";
import { CardSpec, assetPath, newAssetKeyLike, parseAssetPath, type AssetKey } from "@hbm/spec";
import type { Storage } from "@hbm/storage";
import { deleteCardFiles } from "./card-files";
import { collageKeyProblems } from "./collage";
import { logEvent, type Logger } from "./log";

export type CopyCardResult =
  | { kind: "copied"; id: string }
  /** No such card, or someone else's: one answer. */
  | { kind: "not_found" }
  /** The stored card cannot be read by this version of the app, so there is nothing to copy. */
  | { kind: "unreadable" }
  /** A photo or clip the card shows is not in the bucket. */
  | { kind: "photos_missing" }
  /** The copy's files do not fit in the account's upload allowance. */
  | { kind: "no_room" };

export type CopyCardDeps = { db: PrismaClient; storage: Pick<Storage, "headAsset" | "copyAsset" | "deleteAssets">; log?: Logger };

/** How many files are copied at once. */
const AT_A_TIME = 4;

/**
 * A new draft in the same account with this card's look, words, photos and clips. The name is empty, and there is no password, date,
 * order or opened mark. Every file is copied to a key under the new card, never shared, because each card's files go with that
 * card. Order matters: the files first, then the card in one statement (`createCopiedCard`), so a copy that stops half way
 * leaves no card in My Cards. Its files, if any were made, are deleted at once, and `sweepOrphanFiles` takes what that missed.
 * The files count towards the upload limit like any upload. Any card of this owner can be copied: paid or not, open or closed.
 */
export async function copyCard(deps: CopyCardDeps, input: { userId: string; cardId: string }): Promise<CopyCardResult> {
  const { db, storage } = deps;
  const log = deps.log ?? logEvent;
  const found = await db.card.findFirst({ where: { id: input.cardId, ownerId: input.userId }, select: { spec: true } });
  if (!found) return { kind: "not_found" };
  const parsed = CardSpec.safeParse(found.spec);
  if (!parsed.success) return { kind: "unreadable" };
  const source = parsed.data;
  // A card that points at another card's files is not copied: the copy would hand out files this card does not own.
  if (collageKeyProblems(input.cardId, source).some((p) => p.message === "this photo belongs to another card")) return { kind: "unreadable" };

  const id = crypto.randomUUID();
  const pairs = source.reward.kind === "collage" ? source.reward.items.map((item) => ({ from: parseAssetPath(item.src) as AssetKey, to: newAssetKeyLike(id, parseAssetPath(item.src) as AssetKey) })) : [];
  const heads = await Promise.all(pairs.map((p) => storage.headAsset(p.from)));
  if (heads.some((h) => h === null)) return { kind: "photos_missing" };
  const kb = Math.ceil(heads.reduce((sum, h) => sum + (h?.bytes ?? 0), 0) / 1024);

  const spec = CardSpec.parse({
    ...source,
    recipient: { ...source.recipient, name: "" },
    lock: { opensOn: null, password: null },
    reward: source.reward.kind === "collage" ? { ...source.reward, items: source.reward.items.map((item, i) => ({ ...item, src: assetPath(pairs[i]!.to) })) } : source.reward,
  });

  try {
    for (let i = 0; i < pairs.length; i += AT_A_TIME) {
      // Wait for every copy of the batch to end, even after one fails: a copy still on its way would land after the cleanup and be left behind.
      const ended = await Promise.allSettled(pairs.slice(i, i + AT_A_TIME).map((p) => storage.copyAsset(p.from, p.to)));
      const failed = ended.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    }
    const made = await createCopiedCard(db, { id, ownerId: input.userId, spec, kb });
    if (!made.ok) {
      await forget(storage, id, log);
      return { kind: "no_room" };
    }
  } catch (error) {
    await forget(storage, id, log);
    throw error;
  }
  log({ evt: "card_copied", cardId: input.cardId, copyId: id, files: pairs.length, kb });
  return { kind: "copied", id };
}

/** Delete the files of a copy that was not made. Best effort: if the bucket is down too, the daily sweep takes them. */
async function forget(storage: Pick<Storage, "deleteAssets">, id: string, log: Logger) {
  try {
    await deleteCardFiles(storage, id);
  } catch (error) {
    log({ evt: "card_copy_cleanup", copyId: id, outcome: "left_for_sweep", error: error instanceof Error ? error.name : "unknown" });
  }
}
