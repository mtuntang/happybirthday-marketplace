import { CATALOG, type EditState, type OrderStatus } from "@hbm/spec";

/** The state column on the dashboard. A card with a paid order is live: `open` while it can be edited (the page adds the deadline), `final` after. */
export function stateLabel(state: EditState): string {
  switch (state.kind) {
    case "draft":
      return "draft";
    case "open":
      return "editable until";
    case "closed":
      return "final";
  }
}

export const isLive = (state: EditState): boolean => state.kind !== "draft";

/** The catalog's display name for an occasion, or the raw id for one the catalog no longer lists. */
export const occasionName = (id: string): string => CATALOG.occasion.find((p) => p.id === id)?.name ?? id;

/** The slice of an order the dashboard shows. */
export type OrderRow = { status: OrderStatus; amountCents: number; currency: string; paidAt: Date | null; createdAt: Date; receiptUrl: string | null };

/** `$8 CAD`, `$7 USD`, `$12.34 CAD`: the one way a price is written. The code stays, because both currencies use `$`. */
export const formatMoney = (amountCents: number, currency: string): string => {
  const code = currency.toUpperCase();
  const amount = new Intl.NumberFormat("en-CA", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", trailingZeroDisplay: "stripIfInteger" });
  return `${amount.format(amountCents / 100)} ${code}`;
};

const ORDER_LABEL: Record<OrderStatus, string> = { pending: "awaiting payment", paid: "paid", expired: "expired", refunded: "refunded" };

/** One line per order on a card: its amount, status and date. A paid order shows when it was paid, any other when it was started. */
export function orderSummary(order: OrderRow): { amount: string; status: string; date: Date } {
  return { amount: formatMoney(order.amountCents, order.currency), status: ORDER_LABEL[order.status], date: order.paidAt ?? order.createdAt };
}

/** A receipt link is shown only when it is plain https, so a bad value in the database cannot become a `javascript:` link. */
export const receiptHref = (url: string | null): string | null => (url?.startsWith("https://") ? url : null);

/** Newest order first. */
export const newestFirst = <T extends { createdAt: Date }>(orders: readonly T[]): T[] => [...orders].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
