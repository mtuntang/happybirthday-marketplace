import { Prisma } from "@prisma/client";
import type { PrismaClient } from "./client";

/**
 * Why a card was not deleted. `not_found` is also a card of someone else, so ids cannot be probed. `pending` is an
 * order that is still open: the caller closes it at Stripe and tries again.
 */
export type DeleteDraftResult = { ok: true } | { ok: false; reason: "not_found" | "paid" | "refunded" | "pending" };

/**
 * Delete a card that was never paid, with its expired orders and, through `deleteFiles`, its stored files. Nothing
 * is deleted unless the card has no order but expired ones, and that is read under a lock on the card: a new order
 * needs a share lock on the card row, so it waits for this to end (and then finds no card), and an order that is
 * already there is seen. Expired orders go with the card: they were never charged, and the database keeps an order
 * only for a card (Restrict). A paid, refunded or open order stops the delete, and if one still got in, the card's
 * foreign key refuses to delete it and the whole transaction is undone.
 *
 * `deleteFiles` runs before the commit. If it fails, the card and its orders stay: the caller can ask again.
 */
export async function deleteDraftCard(db: PrismaClient, input: { cardId: string; ownerId: string }, deleteFiles: () => Promise<unknown>): Promise<DeleteDraftResult> {
  const { cardId, ownerId } = input;
  try {
    return await db.$transaction(
      async (tx): Promise<DeleteDraftResult> => {
        const held = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Card" WHERE "id" = ${cardId} AND "ownerId" = ${ownerId} FOR UPDATE`;
        if (held.length === 0) return { ok: false, reason: "not_found" };
        const orders = await tx.order.findMany({ where: { cardId }, select: { status: true } });
        if (orders.some((o) => o.status === "paid")) return { ok: false, reason: "paid" };
        if (orders.some((o) => o.status === "refunded")) return { ok: false, reason: "refunded" };
        if (orders.some((o) => o.status === "pending")) return { ok: false, reason: "pending" };
        await tx.order.deleteMany({ where: { cardId, status: "expired" } });
        await tx.card.delete({ where: { id: cardId } });
        await deleteFiles();
        return { ok: true };
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return { ok: false, reason: "pending" }; // an order the lock did not show: the card refused to go
    throw error;
  }
}
