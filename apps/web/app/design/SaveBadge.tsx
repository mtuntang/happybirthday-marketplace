import type { SaveStatus } from "./useCardSave";

const BADGE = { idle: "saved", saved: "saved", saving: "saving", failed: "unsaved", changed: "unsaved", closed: null } as const satisfies Record<SaveStatus["kind"], string | null>;
const WORDS = { saved: "Saved", saving: "Saving…", unsaved: "Not saved" };

/**
 * The save status in one or two words, beside the card, so it stays in sight while the buyer fills in the form. The sentence
 * under the title says the same with the reason, and is the one a screen reader announces.
 */
export function SaveBadge({ status }: { status: SaveStatus }) {
  const kind = BADGE[status.kind];
  return kind && <p key={kind} className={`save-badge ${kind}`} aria-hidden>{WORDS[kind]}</p>;
}
