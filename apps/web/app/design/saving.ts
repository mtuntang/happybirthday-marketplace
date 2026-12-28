// Talking to the card API from the builder. `bun test` covers `outcomeOf`.
import type { CardSpec } from "@hbm/spec";

/** What a save came to. The builder shows each one differently. */
export type SaveOutcome =
  | { kind: "saved" }
  /** The card's edit window ended. The form turns read-only. */
  | { kind: "closed" }
  | { kind: "signed_out" }
  | { kind: "failed"; message: string };

/** Map an API response to the outcome the builder reacts to. The status codes are the contract in `lib/api.ts`. */
export function outcomeOf(status: number): SaveOutcome {
  if (status >= 200 && status < 300) return { kind: "saved" };
  if (status === 409) return { kind: "closed" };
  if (status === 401) return { kind: "signed_out" };
  if (status === 404) return { kind: "failed", message: "This card is no longer in your account." };
  if (status === 429) return { kind: "failed", message: "You have saved a lot in a short time. Try again a little later." };
  if (status === 422) return { kind: "failed", message: "The card has a field the server rejected." };
  return NETWORK_FAILURE;
}

const NETWORK_FAILURE = { kind: "failed", message: "Could not save. Check your connection." } as const;

const send = (url: string, method: "POST" | "PUT", spec: CardSpec) =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(spec) });

/** Set when the builder was opened from the end of a card, and kept through sign-up until the new card is saved. */
const VIA_KEY = "hbm:via:v1";
export function rememberVia(query: URLSearchParams) {
  if (query.get("via") !== "card") return;
  try { localStorage.setItem(VIA_KEY, "card"); } catch { /* storage is blocked: the card is just not counted as one of these */ }
}
function takeVia(): string {
  try {
    const via = localStorage.getItem(VIA_KEY) === "card" ? "?via=card" : "";
    localStorage.removeItem(VIA_KEY);
    return via;
  } catch {
    return "";
  }
}

export type CreateOutcome = { kind: "created"; id: string } | Exclude<SaveOutcome, { kind: "saved" }>;

export async function createCard(spec: CardSpec): Promise<CreateOutcome> {
  try {
    const via = takeVia();
    const res = await send(`/api/cards${via}`, "POST", spec);
    const outcome = outcomeOf(res.status);
    if (outcome.kind !== "saved") {
      rememberVia(new URLSearchParams(via)); // for the next try
      return outcome;
    }
    const { id } = (await res.json()) as { id: string };
    return { kind: "created", id };
  } catch {
    return NETWORK_FAILURE;
  }
}

export async function updateCard(id: string, spec: CardSpec): Promise<SaveOutcome> {
  try {
    return outcomeOf((await send(`/api/cards/${encodeURIComponent(id)}`, "PUT", spec)).status);
  } catch {
    return NETWORK_FAILURE;
  }
}
