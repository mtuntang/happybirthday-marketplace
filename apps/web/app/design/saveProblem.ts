// Why the latest change is not saved, in a few words. `bun test` covers it.
import { firstBadField } from "./checkout";
import type { FieldErrors } from "./draft";

const NO_PHOTO = "Add a photo or clip to save your latest changes.";
/** The buyer chose Photos & clips and has not added one yet: nothing is wrong, so the page does not show it as an error. */
const noPhotoYet = (errors: FieldErrors): boolean => Object.keys(errors).length === 1 && /^At least/.test(errors["reward.items"] ?? "");
export const isWaiting = (message: string): boolean => message === NO_PHOTO;

/** What to tell the buyer while the form has errors: the first box with one, from the top. `ageLabel` is the occasion's word for the age box. */
export function notSavedReason(errors: FieldErrors, ageLabel = "Age"): string {
  if (noPhotoYet(errors)) return NO_PHOTO;
  const bad = firstBadField(errors, ageLabel);
  return bad ? `Latest change not saved. ${bad.label}: ${bad.error}` : "Latest change not saved.";
}
