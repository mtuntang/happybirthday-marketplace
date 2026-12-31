// What a buyer can leave as it came. The builder asks about it before it takes them to pay. Pure, so `bun test` covers it.
import { defaultLetter, type Draft } from "./draft";

/** One thing the buyer has not made their own, and the box to take them to. */
export type BlankPart = { kind: "name" | "wish" | "letter"; fieldId: string };

/**
 * What is still empty or still the sample on the card, in the order of the form. The pack choices, the first words and the
 * sender can stay as they are and nothing is asked: the card reads fine without them. The name, the wish and the sample
 * letter are what make the card theirs. The builder's button and the dashboard's button both ask through this.
 */
export function blankParts(draft: Draft): BlankPart[] {
  const parts: BlankPart[] = [];
  if (draft.recipient.name.trim() === "") parts.push({ kind: "name", fieldId: "name" });
  if (draft.message.body.trim() === "") parts.push({ kind: "wish", fieldId: "body" });
  const [sample] = defaultLetter().paragraphs;
  if (draft.reward.kind === "letter" && draft.reward.paragraphs.length === 1 && draft.reward.paragraphs[0]?.trim() === sample) parts.push({ kind: "letter", fieldId: "paragraph-0" });
  return parts;
}

/** The short question that names what is missing. Empty when nothing is. */
export function blankQuestion(parts: BlankPart[]): string {
  const empty = parts.filter((p) => p.kind !== "letter").map((p) => `no ${p.kind}`);
  const sentences = [empty.length > 0 && `Your card has ${empty.join(" and ")} yet.`, parts.some((p) => p.kind === "letter") && "The letter is still the sample one."].filter(Boolean);
  return sentences.length === 0 ? "" : `${sentences.join(" ")} Add ${parts.length > 1 ? "them" : "it"} now?`;
}

/** Take the buyer to a box: scroll it into view, clear of the preview that is pinned to the top of a phone, and focus it. */
export function focusBox(id: string) {
  const box = document.getElementById(id);
  if (!box) return;
  box.scrollIntoView({ block: matchMedia("(max-width: 899px)").matches ? "start" : "center" });
  box.focus({ preventScroll: true });
}
