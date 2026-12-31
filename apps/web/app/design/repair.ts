import type { CardSpec, DamagedPart } from "@hbm/spec";
import type { Draft } from "./draft";

/**
 * A hash no answer makes (a real one is 0 or more). It stands in for a password that could not be read. The card fails the schema
 * while it is there, so it cannot be saved until the buyer types a new password or removes it. Dropping the lock without asking
 * would open the card to anyone who has the link.
 */
export const LOST_PASSWORD_HASH = -1;

export const isLostPassword = (password: Draft["lock"]["password"]): boolean => password?.hash === LOST_PASSWORD_HASH;

/** What the builder starts from for a card that was read in part: the salvage, and a stand-in where the password was lost. */
export function repairDraft(spec: CardSpec, lost: readonly DamagedPart[]): Draft {
  const draft = spec as Draft;
  if (!lost.includes("password")) return draft;
  return { ...draft, lock: { ...draft.lock, password: { match: "exact", hint: "", hash: LOST_PASSWORD_HASH } } };
}
