import type { SaveStatus } from "./useCardSave";

const BADGE = { idle: "saved", saved: "saved", saving: "saving", failed: "unsaved", changed: "unsaved", closed: null } as const satisfies Record<SaveStatus["kind"], string | null>;
const WORDS = { saved: "Saved", saving: "Saving…", unsaved: "Not saved" };

/** Go to the first field with an error, or to the full sentence under the title when the form is fine and the save itself failed. */
const showReason = () => (document.querySelector(".form .field-error") ?? document.querySelector(".save-status"))?.scrollIntoView({ block: "end" });

/**
 * The save status in one or two words, beside the card, so it stays in sight while the buyer fills in the form. The sentence
 * under the title is the one a screen reader announces, so only the button is there for it.
 */
export function SaveBadge({ status }: { status: SaveStatus }) {
  const kind = BADGE[status.kind];
  if (!kind) return null;
  if (kind === "unsaved") {
    return (
      <button key={kind} type="button" className="save-badge unsaved" aria-label="Not saved: show why" onClick={showReason}>
        {WORDS.unsaved}
      </button>
    );
  }
  return <p key={kind} className={`save-badge ${kind}`} aria-hidden>{WORDS[kind]}</p>;
}
