import { parseCardSpec, type CardSpec } from "@hbm/spec";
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

const readable = ({ cardId, userId }: { cardId: string; userId: string | null }) => {
  const live = { orders: { some: { status: "paid" as const } } };
  return { id: cardId, ...(userId === null ? live : { OR: [{ ownerId: userId }, live] }) };
};
