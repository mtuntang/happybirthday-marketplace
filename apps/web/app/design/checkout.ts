// Starting a payment from the builder. `bun test` covers `checkoutOutcome`.

/** What asking the server to start a payment came to. */
export type CheckoutOutcome =
  /** Send the browser to Stripe. */
  | { kind: "redirect"; url: string }
  /** The card is already paid for, and `link` is where it lives. */
  | { kind: "live"; link: string }
  | { kind: "signed_out" }
  | { kind: "failed"; message: string };

const GENERIC = "Could not start checkout. Try again in a moment.";

/** Map the response of `POST /api/checkout` to the outcome the builder reacts to. The statuses are the contract in `lib/api.ts`. */
export function checkoutOutcome(status: number, body: unknown): CheckoutOutcome {
  const data = (typeof body === "object" && body !== null ? body : {}) as { url?: unknown; link?: unknown; error?: unknown };
  if (status === 200 && typeof data.url === "string" && /^https?:\/\//.test(data.url)) return { kind: "redirect", url: data.url };
  if (status === 409 && data.error === "already_live" && typeof data.link === "string") return { kind: "live", link: data.link };
  if (status === 409 && data.error === "payment_in_progress") return { kind: "failed", message: "An earlier payment for this card is still being confirmed. Check your cards in a minute." };
  if (status === 401) return { kind: "signed_out" };
  if (status === 404) return { kind: "failed", message: "This card is no longer in your account." };
  if (status === 429) return { kind: "failed", message: "That is a lot of checkouts in a row. Wait ten minutes, then try again." };
  if (status === 503) return { kind: "failed", message: "Payments are not available right now." };
  return { kind: "failed", message: GENERIC };
}

export async function requestCheckout(cardId: string): Promise<CheckoutOutcome> {
  try {
    const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardId }) });
    return checkoutOutcome(res.status, await res.json().catch(() => null));
  } catch {
    return { kind: "failed", message: GENERIC };
  }
}
