export type Currency = "cad" | "usd";
export type Price = { amountCents: number; currency: Currency };

/** The two prices. Changing one is a one-number edit. */
const PRICES = {
  canada: { amountCents: 800, currency: "cad" },
  elsewhere: { amountCents: 700, currency: "usd" },
} satisfies Record<string, Price>;

/**
 * What a card costs a buyer in `country`, a two-letter code in upper case such as `"CA"`, or `null`
 * when it is not known. Canada pays 8 CAD and everyone else, unknown included, pays 7 USD.
 * The server works the country out from its request headers and passes the price down to the pages, so
 * a buyer cannot name their own price. A client component must not call this.
 */
export const priceFor = (country: string | null): Price => ({ ...(country === "CA" ? PRICES.canada : PRICES.elsewhere) });
