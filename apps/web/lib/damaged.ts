import { damagedWords, type DamagedPart, type EditState } from "@hbm/spec";

/**
 * Where a buyer can write for help with a card we cannot read. There is none yet, so it is null and the page shows nothing for it.
 * Put the address here, and every page that tells a buyer about a damaged card shows it.
 */
export const HELP_ADDRESS: string | null = null;

export const DAMAGE_CAUSE = "This is a fault on our side, most likely after an update. You did nothing wrong.";

/** What is damaged, in the buyer's words. */
export function damageWhat(lost: readonly DamagedPart[]): string {
  if (lost.includes("card")) return "Nothing in this card can be read.";
  return lost.length ? `What is damaged: ${damagedWords(lost)}.` : "Something in this card can't be read.";
}

/** What the buyer can do, by what the card allows. A card that is closed cannot be changed, so it cannot be repaired. */
export function damageWay(state: EditState, lost: readonly DamagedPart[]): { repair: boolean; text: string } {
  if (state.kind === "closed") return { repair: false, text: "This card can't be changed any more, so it can't be repaired. Your payment is safe on record." };
  const rest = lost.includes("card") ? "You enter the whole card again." : "What we can still read stays. You enter the rest again.";
  return { repair: true, text: state.kind === "open" ? `You can repair it. ${rest} Your card stays paid, with the same link and time to edit.` : `You can repair it. ${rest}` };
}

/** What the builder says at the top of a repair. The password is not here: it is not at the start, it waits for the buyer (`repairPasswordNote`). */
export function repairIntro(lost: readonly DamagedPart[]): string {
  if (lost.includes("card")) return "We could not read any of this card, so it starts again. Enter it again.";
  const parts = lost.filter((part) => part !== "password");
  if (parts.length) return `We could not read ${damagedWords(parts)}. ${parts.length > 1 ? "They are" : "It is"} back at the start. Enter again what you want.`;
  return lost.length ? "" : "Some of this card could not be read. Look it over.";
}

/** Said at the top of a repair when the password was lost. The card cannot be saved until the buyer decides. */
export const repairPasswordNote = (): string => "We could not read the password. Under Lock, type a new one or remove it. Until then the card can't be saved.";

/** Said beside the password box, where the buyer decides. */
export const lostPasswordNote = (): string => "Type a new password, or choose Remove password.";
