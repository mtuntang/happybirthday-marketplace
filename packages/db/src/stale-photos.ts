import { CardSpec, collageKeys } from "@hbm/spec";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Db } from "./client";

/**
 * A card whose photos may go: it has uploads, nobody touched it since `cutoff`, and no order of it is anything but
 * expired. A card that was ever paid, is being paid for or was refunded is never one, whatever its age.
 */
const stale = (cutoff: Date) =>
  ({ uploadedKb: { gt: 0 }, updatedAt: { lt: cutoff }, orders: { none: { OR: [{ status: { not: "expired" } }, { paidAt: { not: null } }, { createdAt: { gte: cutoff } }] } } }) satisfies Prisma.CardWhereInput;

export const findStaleCards = (db: Db, cutoff: Date): Promise<{ id: string; uploadedKb: number }[]> =>
  db.card.findMany({ where: stale(cutoff), select: { id: true, uploadedKb: true }, orderBy: { updatedAt: "asc" } });

/**
 * Take the photos off a stale card, then delete them. Returns false, having deleted nothing, when the card is not stale
 * (any more) or cannot be read. The card is saved without its photos before a single object goes, and `updatedAt` stays
 * as it was, so a crash at any point leaves a card that shows no missing photo and that the next run finds again.
 */
export async function clearStalePhotos(
  db: PrismaClient,
  input: { cardId: string; cutoff: Date; /** What a photo reward becomes. */ reward: CardSpec["reward"] },
  bucket: { list: () => Promise<string[]>; deleteAll: () => Promise<unknown> },
): Promise<boolean> {
  const { cardId, cutoff } = input;
  /** The card, locked against saves, uploads and new orders, if it is still stale. */
  const hold = async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw`SELECT "id" FROM "Card" WHERE "id" = ${cardId} FOR UPDATE`;
    return tx.card.findFirst({ where: { id: cardId, ...stale(cutoff) } });
  };

  const stored = await bucket.list();
  const released = await db.$transaction(async (tx) => {
    const card = await hold(tx);
    const spec = CardSpec.safeParse(card?.spec).data;
    if (!card || !spec) return false;
    const shown: string[] = collageKeys(spec);
    const gone = [...new Set([...card.discardedKeys, ...stored, ...shown])]; // `saveSpec` refuses these, so an old open tab cannot bring one back
    const next = shown.length ? { spec: CardSpec.parse({ ...spec, reward: input.reward }) as Prisma.InputJsonValue } : {};
    await tx.card.update({ where: { id: cardId }, data: { ...next, discardedKeys: gone, updatedAt: card.updatedAt } });
    return true;
  });
  if (!released) return false;

  return db.$transaction(
    async (tx) => {
      const card = await hold(tx);
      if (!card) return false; // its owner came back in between
      await bucket.deleteAll();
      await tx.card.update({ where: { id: cardId }, data: { uploadedKb: 0, updatedAt: card.updatedAt } });
      return true;
    },
    { timeout: 60_000 },
  );
}
