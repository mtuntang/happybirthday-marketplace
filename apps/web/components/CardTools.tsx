"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** What the buyer is told when the server says no. Plain words: no status codes, no ids. */
const WHY: Record<string, string> = {
  has_payment: "This card has a payment on record, so it can't be deleted.",
  payment_in_progress: "A payment for this card is still going through. Try again in a few minutes.",
  payments_unavailable: "We can't close this card's checkout right now. Try again later.",
  rate_limited: "That is a lot of deletes in a row. Try again later.",
};
/** The same for Make a copy. */
const WHY_NOT_COPIED: Record<string, string> = {
  cannot_copy: "Some photos or clips of this card are missing, so it can't be copied.",
  upload_refused: "There is not enough room for a copy of the photos. Delete a card you don't need, then try again.",
  rate_limited: "That is a lot of copies in a row. Try again later.",
};
const TRY_AGAIN = "That did not work. Please try again.";

/**
 * The quiet links on a card in My Cards that make or remove a card. Make a copy opens the new draft in the builder, where its name is
 * filled in. Delete asks once, in the row, then the server decides: the buyer is told in words why a card stays, and a card that is
 * gone already counts as deleted. `who` names the card for a screen reader, because every row has the same links.
 */
export function CardTools({ cardId, who, canDelete, canCopy }: { cardId: string; who: string; canDelete: boolean; canCopy: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyProblem, setCopyProblem] = useState<string | null>(null);
  const question = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) question.current?.focus();
    else if (wasAsking.current) link.current?.focus(); // back to the link they pressed
    wasAsking.current = asking;
  }, [asking]);

  const stop = () => {
    setAsking(false);
    setProblem(null);
  };

  async function remove() {
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(cardId)}`, { method: "DELETE", headers: { "content-type": "application/json" } });
      if (res.ok || res.status === 404) {
        // Gone, or gone already. The list is drawn again without it, and the page's title takes the focus the row had.
        router.refresh();
        const title = document.querySelector<HTMLElement>("main h1");
        title?.setAttribute("tabindex", "-1");
        title?.focus();
        return;
      }
      const body: { error?: string } | null = await res.json().catch(() => null);
      setProblem((body?.error && WHY[body.error]) || TRY_AGAIN);
    } catch {
      setProblem(TRY_AGAIN);
    }
    setBusy(false);
  }

  async function copy() {
    setCopying(true);
    setCopyProblem(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(cardId)}/copy`, { method: "POST", headers: { "content-type": "application/json" } });
      if (res.ok) {
        const { id }: { id: string } = await res.json();
        router.push(`/design?card=${encodeURIComponent(id)}`); // the name is empty: that is the next thing to fill in
        return;
      }
      if (res.status === 404) router.refresh(); // this card is not here any more
      const body: { error?: string } | null = await res.json().catch(() => null);
      setCopyProblem((body?.error && WHY_NOT_COPIED[body.error]) || (res.status === 404 ? "This card is not here any more." : TRY_AGAIN));
    } catch {
      setCopyProblem(TRY_AGAIN);
    }
    setCopying(false);
  }

  const copyLink = canCopy && (
    <button type="button" className="link-button" disabled={copying} aria-busy={copying} onClick={copy}>
      {copying ? "Making a copy…" : "Make a copy"}
      <span className="sr-only"> of {who}</span>
    </button>
  );
  const copyNote = copyProblem && (
    <p className="delete-problem tool-problem" role="alert">
      {copyProblem}
    </p>
  );
  if (!canDelete) return <>{copyLink}{copyNote}</>;
  if (!asking)
    return (
      <>
        {copyLink}
        <button type="button" className="link-button" ref={link} onClick={() => setAsking(true)}>
          Delete<span className="sr-only"> draft for {who}</span>
        </button>
        {copyNote}
      </>
    );
  return (
    <>
      {copyLink}
      <div className="delete-ask" role="group" aria-labelledby={`ask-${cardId}`} tabIndex={-1} ref={question} onKeyDown={(e) => e.key === "Escape" && !busy && stop()}>
        <p id={`ask-${cardId}`}>Delete this draft? You can't undo this.</p>
        <div className="delete-ask-actions">
          <button type="button" className="btn" disabled={busy} onClick={remove}>
            {busy ? "Deleting…" : "Delete"}
          </button>
          <button type="button" className="link-button" disabled={busy} onClick={stop}>
            Keep it
          </button>
        </div>
        {problem && (
          <p className="delete-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
      {copyNote}
    </>
  );
}
