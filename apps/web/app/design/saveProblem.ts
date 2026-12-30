// Why the latest change is not saved, in a few words. `bun test` covers it.
import type { FieldErrors } from "./draft";

// The form's boxes in the order the buyer meets them. A key without a box of its own (`lock.password.hash`) belongs to the longest key it starts with.
const BOXES: [key: string, label: string][] = [
  ["recipient.name", "Name"],
  ["recipient.age", "Age"],
  ["message.line", "First words"],
  ["message.body", "Wish"],
  ["message.from", "From"],
  ["lock.password.hint", "Hint"],
  ["lock.password", "Password"],
  ["lock.opensOn", "Opens on"],
  ["reward.items", "Photos & clips"],
  ["reward.sign", "Sign-off"],
];

const place = (key: string): { rank: number; label: string } => {
  const paragraph = /^reward\.paragraphs\.(\d+)$/.exec(key);
  // Between the lock and the sign-off, where the form has them.
  if (paragraph) return { rank: BOXES.length - 1.5 + Number(paragraph[1]) / 1000, label: `Paragraph ${Number(paragraph[1]) + 1}` };
  let best = -1;
  BOXES.forEach(([prefix], i) => {
    if ((key === prefix || key.startsWith(`${prefix}.`)) && (best < 0 || prefix.length > BOXES[best]![0].length)) best = i;
  });
  return best < 0 ? { rank: BOXES.length + 1, label: "The card" } : { rank: best, label: BOXES[best]![1] };
};

const NO_PHOTO = "Add a photo or clip to save your latest changes.";
/** The buyer chose Photos & clips and has not added one yet: nothing is wrong, so the page does not show it as an error. */
const noPhotoYet = (errors: FieldErrors): boolean => Object.keys(errors).length === 1 && /^At least/.test(errors["reward.items"] ?? "");
export const isWaiting = (message: string): boolean => message === NO_PHOTO;

/** What to tell the buyer while the form has errors: the first box with one, from the top. `ageLabel` is the occasion's word for the age box. */
export function notSavedReason(errors: FieldErrors, ageLabel = "Age"): string {
  const first = Object.entries(errors)
    .map(([key, error]) => ({ ...place(key), error }))
    .sort((a, b) => a.rank - b.rank)[0];
  if (!first) return "Latest change not saved.";
  if (noPhotoYet(errors)) return NO_PHOTO;
  return `Latest change not saved. ${first.label === "Age" ? ageLabel : first.label}: ${first.error}`;
}
