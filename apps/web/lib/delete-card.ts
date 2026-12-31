import { deleteDraftCard, markOrderExpired, type PrismaClient } from "@hbm/db";
import type { Storage } from "@hbm/storage";
import { deleteCardFiles } from "./card-files";
import { fulfill } from "./fulfill";
import type { PaymentGateway } from "./gateway";
import { logEvent, type Logger } from "./log";

export type DeleteCardResult =
  | { kind: "deleted" }
  /** No such card, or someone else's, or already deleted: one answer for all three. */
  | { kind: "not_found" }
  /** The card has a paid or a refunded order, so its payment is on record and it stays. */
  | { kind: "has_payment"; reason: "paid" | "refunded" }
  /** A payment for it is going through, or Stripe would not close its checkout. */
  | { kind: "payment_in_progress" }
  /** The card has an open checkout and there is no way to close it (no Stripe keys). */
  | { kind: "payments_unavailable" };

export type DeleteCardDeps = { db: PrismaClient; gateway: PaymentGateway | null; storage: Pick<Storage, "deleteAssets">; log?: Logger };

/** How often the delete looks again, when a checkout is opened between its look and its lock. */
const TRIES = 3;

/**
 * Delete a draft, its expired orders and its files. Any open checkout is closed at Stripe first, and one that turns out to be paid
 * settles as a payment and stops the delete. Then `deleteDraftCard` decides under a lock on the card, so a payment that lands
 * at the same moment either comes first (the card stays) or finds no card to pay for. Asking twice is harmless: the second
 * finds no card. A card that cannot be read can be deleted too, because nothing here reads its spec.
 */
export async function deleteDraft(deps: DeleteCardDeps, input: { userId: string; cardId: string }): Promise<DeleteCardResult> {
  const { db, gateway, storage } = deps;
  const log = deps.log ?? logEvent;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const orders = await db.order.findMany({ where: { cardId: input.cardId, card: { ownerId: input.userId } }, select: { status: true, stripeSessionId: true } });
    for (const { status, stripeSessionId } of orders) {
      if (status !== "pending") continue;
      if (!gateway) return { kind: "payments_unavailable" };
      if ((await gateway.expireSession(stripeSessionId)) === "expired") {
        await markOrderExpired(db, stripeSessionId);
        continue;
      }
      // Paid after all, or being paid: let the one payment path settle it, and keep the card.
      const settled = await fulfill({ db, gateway, log }, stripeSessionId);
      return settled.kind === "settled" && settled.orderStatus === "paid" ? { kind: "has_payment", reason: "paid" } : { kind: "payment_in_progress" };
    }

    const result = await deleteDraftCard(db, { cardId: input.cardId, ownerId: input.userId }, () => deleteCardFiles(storage, input.cardId));
    if (result.ok) {
      log({ evt: "card_deleted", cardId: input.cardId });
      return { kind: "deleted" };
    }
    if (result.reason === "paid" || result.reason === "refunded") return { kind: "has_payment", reason: result.reason };
    if (result.reason === "not_found") return { kind: "not_found" };
    // `pending`: a checkout was opened after the look above. Close it and look again.
  }
  return { kind: "payment_in_progress" };
}
