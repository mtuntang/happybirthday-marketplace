/** How long a buyer can edit a card after paying. The only place this number lives. */
export const EDIT_WINDOW_DAYS = 7;

export const EDIT_WINDOW_MS = EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export const ORDER_STATUSES = ["pending", "paid", "expired", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** The slice of an order that decides whether its card can be edited. */
export type OrderFacts = { status: OrderStatus; editableUntil: Date | null };

export type EditState = { kind: "draft" } | { kind: "open"; until: Date } | { kind: "closed" };

/** When an edit window that opens at `paidAt` ends. */
export const editableUntilFor = (paidAt: Date): Date => new Date(paidAt.getTime() + EDIT_WINDOW_MS);

/**
 * A card with no paid order is a draft, and a refunded order is not paid.
 * A paid order keeps the card open until its stored `editableUntil`, and closed from that instant on.
 * A paid order with no `editableUntil` cannot arise from `markOrderPaid`, and the database forbids it.
 * If one appears anyway it counts as closed, so bad data never grants an edit.
 */
export function editState(orders: readonly OrderFacts[], now: Date): EditState {
  const paid = orders.find((o) => o.status === "paid");
  if (!paid) return { kind: "draft" };
  if (paid.editableUntil && now.getTime() < paid.editableUntil.getTime()) {
    return { kind: "open", until: paid.editableUntil };
  }
  return { kind: "closed" };
}
