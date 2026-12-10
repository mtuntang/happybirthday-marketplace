import type { CardSpec } from "./schema";

export type Price = { amountCents: number; currency: string };

const FLAT_PRICE: Price = { amountCents: 500, currency: "cad" };

/** What a card costs. Only the server calls this, so a buyer cannot name their own price. */
export const priceFor = (_spec: CardSpec): Price => ({ ...FLAT_PRICE });
