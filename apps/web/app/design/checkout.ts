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

/** Why "Continue to checkout" is grey, in words for the buyer. `fieldId` is the box to take them to, with `goTo` as the button's words. */
export type CheckoutBlock = { text: string; fieldId?: string; goTo?: string; /** Nothing is wrong and it passes by itself, so it is not shown as an error. */ wait?: true };

// The form's boxes in the order the buyer meets them, so the first error found is the one nearest the top.
const FIELD_ORDER: { key: string; id: string; label: string }[] = [
  { key: "recipient.name", id: "name", label: "Name" },
  { key: "recipient.age", id: "age", label: "Age" },
  { key: "message.line", id: "line", label: "First words" },
  { key: "message.body", id: "body", label: "Wish" },
  { key: "message.from", id: "from", label: "From" },
  { key: "lock.password", id: "password-answer", label: "Password" },
  { key: "lock.password.hint", id: "password-hint", label: "Hint" },
  { key: "lock.opensOn", id: "opens-on", label: "Countdown date" },
  { key: "reward.items", id: "collage-add", label: "Photos & clips" },
  { key: "reward.sign", id: "sign", label: "Sign-off" },
];
const PARAGRAPH = /^reward\.paragraphs\.(\d+)$/;

/** The box a spec error belongs to, and its place in the form. A key such as `lock.password.hash` has no box: it takes the longest key it starts with. */
function locate(key: string, ageLabel: string): { rank: number; id: string; label: string } | null {
  const paragraph = PARAGRAPH.exec(key);
  if (paragraph) return { rank: FIELD_ORDER.findIndex((f) => f.key === "reward.items") + Number(paragraph[1]) / 100, id: `paragraph-${paragraph[1]}`, label: `Paragraph ${Number(paragraph[1]) + 1}` };
  let found = -1;
  FIELD_ORDER.forEach((f, i) => {
    if ((key === f.key || key.startsWith(`${f.key}.`)) && (found < 0 || f.key.length > FIELD_ORDER[found]!.key.length)) found = i;
  });
  const field = FIELD_ORDER[found];
  return field ? { rank: found, id: field.id, label: field.id === "age" ? ageLabel : field.label } : null;
}

/** The box with an error that comes first on the page, or null when no error names a box. */
export function firstBadField(errors: Record<string, string>, ageLabel: string): { id: string; label: string; error: string } | null {
  const found = Object.entries(errors).flatMap(([key, error]) => {
    const at = locate(key, ageLabel);
    return at ? [{ ...at, error }] : [];
  });
  return found.sort((a, b) => a.rank - b.rank)[0] ?? null;
}

/**
 * The reason the checkout button cannot be used right now, or null when it can. With several reasons
 * the first one in the order the buyer would fix them is named: the page loading, a final card, a
 * running upload, then the first bad box from the top of the form.
 */
export function checkoutBlock({ loaded, closed, uploading, errors, ageLabel = "Age" }: { loaded: boolean; closed: boolean; uploading: boolean; errors: Record<string, string>; ageLabel?: string }): CheckoutBlock | null {
  if (!loaded) return { text: "Getting your card ready…", wait: true };
  if (closed) return { text: "This card can't be changed any more, so it can't be paid for." };
  if (uploading) return { text: "Photos or clips are still uploading. Wait for them to finish.", wait: true };
  if (Object.keys(errors).length === 0) return null;
  const bad = firstBadField(errors, ageLabel);
  if (!bad) return { text: "Something on the card needs fixing before you can pay." };
  const text = bad.id === "collage-add" ? "Add a photo or clip to continue." : `Fix ${bad.label} to continue: ${bad.error}`;
  return { text, fieldId: bad.id, goTo: bad.id === "collage-add" ? "Add photos" : `Go to ${bad.label}` };
}
