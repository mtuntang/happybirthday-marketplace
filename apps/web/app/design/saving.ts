// Talking to the card API from the builder. `bun test` covers `outcomeOf`.
import type { CardSpec } from "@hbm/spec";

/** What a save came to. The builder shows each one differently. */
export type SaveOutcome =
  /** `rev` names what the server holds now, for the next save to build on. Not set by a save that sent nothing. */
  | { kind: "saved"; rev?: string }
  /** The card was saved from another tab since this one loaded it. This tab's text is not on the server, and sending it would erase the other's. */
  | { kind: "changed" }
  /** The card's edit window ended. The form turns read-only. */
  | { kind: "closed" }
  | { kind: "signed_out" }
  /** `unsure`: no clear answer came back, so the server may have stored the save or not. */
  | { kind: "failed"; message: string; unsure?: true };

/** Map an API response to the outcome the builder reacts to. The status codes are the contract in `lib/api.ts`; a 409 is `closed` unless its body says `changed_elsewhere`. */
export function outcomeOf(status: number, error?: unknown): SaveOutcome {
  if (status >= 200 && status < 300) return { kind: "saved" };
  if (status === 409) return error === "changed_elsewhere" ? { kind: "changed" } : { kind: "closed" };
  if (status === 401) return { kind: "signed_out" };
  if (status === 404) return { kind: "failed", message: "This card is no longer in your account." };
  if (status === 429) return { kind: "failed", message: "You have saved a lot in a short time. Try again a little later." };
  if (status === 422) return { kind: "failed", message: "The card has a field the server rejected." };
  return NETWORK_FAILURE;
}

const NETWORK_FAILURE = { kind: "failed", message: "Could not save. Check your connection.", unsure: true } as const;

const send = (url: string, method: "POST" | "PUT", spec: CardSpec, baseRev?: string | null) =>
  fetch(url, { method, headers: { "content-type": "application/json", ...(baseRev ? { "x-base-rev": baseRev } : {}) }, body: JSON.stringify(spec) });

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

export type CreateOutcome = { kind: "created"; id: string; rev: string | null } | Exclude<SaveOutcome, { kind: "saved" }>;

export async function createCard(spec: CardSpec): Promise<CreateOutcome> {
  try {
    const via = takeVia();
    const res = await send(`/api/cards${via}`, "POST", spec);
    const outcome = outcomeOf(res.status);
    if (outcome.kind !== "saved") {
      rememberVia(new URLSearchParams(via)); // for the next try
      return outcome;
    }
    const { id, rev } = (await res.json()) as { id: string; rev?: string };
    return { kind: "created", id, rev: rev ?? null };
  } catch {
    return NETWORK_FAILURE;
  }
}

/**
 * Ask the server whether it still holds the revision this tab last saw, without saving anything (a save is rate limited, and a
 * buyer must not be stopped from paying by it). Only a different revision says `changed`: an answer that is missing or odd
 * is left for the request that follows to report.
 */
export async function checkRevision(id: string, baseRev: string | null): Promise<SaveOutcome> {
  if (!baseRev) return { kind: "saved" };
  try {
    const res = await fetch(`/api/cards/${encodeURIComponent(id)}`);
    const body = res.ok ? ((await res.json().catch(() => null)) as { rev?: unknown } | null) : null;
    return typeof body?.rev === "string" && body.rev !== baseRev ? { kind: "changed" } : { kind: "saved" };
  } catch {
    return { kind: "saved" };
  }
}

/** Save `spec` over what the server holds, which `baseRev` says this tab last saw. */
export async function updateCard(id: string, spec: CardSpec, baseRev: string | null): Promise<SaveOutcome> {
  try {
    const res = await send(`/api/cards/${encodeURIComponent(id)}`, "PUT", spec, baseRev);
    const body = (await res.json().catch(() => null)) as { error?: unknown; rev?: unknown } | null;
    const outcome = outcomeOf(res.status, body?.error);
    if (outcome.kind === "failed" && res.status >= 500) return { ...outcome, unsure: true };
    return outcome.kind === "saved" && typeof body?.rev === "string" ? { kind: "saved", rev: body.rev } : outcome;
  } catch {
    return NETWORK_FAILURE;
  }
}
