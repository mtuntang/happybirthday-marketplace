import type { Db } from "./client";

/**
 * Whether a request may read the images of card `cardId`. A live card (one with a paid order) is open to
 * anyone who has the image path, the same capability model as the card's link. A card that is not live
 * is open to its owner only. `userId` is null for a visitor with no session.
 */
export async function canReadCardAssets(db: Db, input: { cardId: string; userId: string | null }): Promise<boolean> {
  const { cardId, userId } = input;
  const live = { orders: { some: { status: "paid" as const } } };
  const card = await db.card.findFirst({
    where: { id: cardId, ...(userId === null ? live : { OR: [{ ownerId: userId }, live] }) },
    select: { id: true },
  });
  return card !== null;
}
