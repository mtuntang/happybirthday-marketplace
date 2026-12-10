import { CATALOG, type EditState, type OrderStatus } from "@hbm/spec";

/** The state column on the dashboard. A card with a paid order is live: `open` while it can be edited, `final` after. */
export function stateLabel(state: EditState): string {
  switch (state.kind) {
    case "draft":
      return "draft";
    case "open":
      return `editable until ${state.until.toISOString().slice(0, 10)}`;
    case "closed":
      return "final";
  }
}

export const isLive = (state: EditState): boolean => state.kind !== "draft";

/** The catalog's display name for an occasion, or the raw id for one the catalog no longer lists. */
export const occasionName = (id: string): string => CATALOG.occasion.find((p) => p.id === id)?.name ?? id;

/** The slice of an order the dashboard shows. */
export type OrderRow = { status: OrderStatus; amountCents: number; currency: string; paidAt: Date | null; createdAt: Date; receiptUrl: string | null };

/** `$5.00 CAD`. */
export const formatMoney = (amountCents: number, currency: string): string => {
  const code = currency.toUpperCase();
  return `${new Intl.NumberFormat("en-CA", { style: "currency", currency: code }).format(amountCents / 100)} ${code}`;
};

const ORDER_LABEL: Record<OrderStatus, string> = { pending: "awaiting payment", paid: "paid", expired: "expired", refunded: "refunded" };

/** One line per order on a card: `$5.00 CAD, paid, 2026-12-10`. A paid order shows when it was paid, any other when it was started. */
export function orderSummary(order: OrderRow): { amount: string; status: string; date: string } {
  return { amount: formatMoney(order.amountCents, order.currency), status: ORDER_LABEL[order.status], date: (order.paidAt ?? order.createdAt).toISOString().slice(0, 10) };
}

/** A receipt link is shown only when it is plain https, so a bad value in the database cannot become a `javascript:` link. */
export const receiptHref = (url: string | null): string | null => (url?.startsWith("https://") ? url : null);

/** Newest order first. */
export const newestFirst = <T extends { createdAt: Date }>(orders: readonly T[]): T[] => [...orders].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
