import { assetPolicy, parseCardSpec, type CardSpec } from "@hbm/spec";
import type { PrismaClient } from "@prisma/client";
import type { Db } from "./client";

/**
 * Whether a request may read the images of card `cardId`. A live card (one with a paid order) is open to
 * anyone who has the image path, the same capability model as the card's link. A card that is not live
 * is open to its owner only. `userId` is null for a visitor with no session.
 */
export async function canReadCardAssets(db: Db, input: { cardId: string; userId: string | null }): Promise<boolean> {
  const card = await db.card.findFirst({ where: readable(input), select: { id: true } });
  return card !== null;
}

/** The spec of a card whose assets this request may read (same rule as `canReadCardAssets`), or null. */
export async function readableCardSpec(db: Db, input: { cardId: string; userId: string | null }): Promise<CardSpec | null> {
  const card = await db.card.findFirst({ where: readable(input), select: { spec: true } });
  return card ? parseCardSpec(card.spec) : null;
}

/** Whether `kb` more fit in the account's allowance, as `reserveUpload` counts it. Without the user's lock, an answer for a look and not for a booking. */
export async function fitsAllowance(db: Db, ownerId: string, kb: number): Promise<boolean> {
  const used = await db.card.aggregate({ where: { ownerId }, _sum: { uploadedKb: true } });
  const live = await db.order.count({ where: { card: { ownerId }, status: "paid" } });
  return (used._sum.uploadedKb ?? 0) + kb <= (assetPolicy.accountUploadBytes / 1024) * (1 + live);
}

/**
 * Count an upload of `bytes` against its owner's allowance, or return false when it does not fit. The allowance is
 * `assetPolicy.accountUploadBytes`, once for the account and once more per live card. It is charged when the URL is
 * issued, not when the file lands: otherwise a client could collect any number of URLs first and use them all after.
 * The caller has checked that `ownerId` owns the card.
 */
export async function reserveUpload(db: PrismaClient, input: { ownerId: string; cardId: string; bytes: number }): Promise<boolean> {
  const { ownerId, cardId } = input;
  const kb = Math.ceil(input.bytes / 1024);
  return db.$transaction(async (tx) => {
    // One reservation per account at a time, or two requests could both see the last free space.
    await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${ownerId} FOR NO KEY UPDATE`;
    if (!(await fitsAllowance(tx, ownerId, kb))) return false;
    // A card deleted since the caller looked (`deleteDraftCard`) has no row to count against.
    const { count } = await tx.card.updateMany({ where: { id: cardId, ownerId }, data: { uploadedKb: { increment: kb } } });
    return count === 1;
  });
}

const readable = ({ cardId, userId }: { cardId: string; userId: string | null }) => {
  const live = { orders: { some: { status: "paid" as const } } };
  return { id: cardId, ...(userId === null ? live : { OR: [{ ownerId: userId }, live] }) };
};
