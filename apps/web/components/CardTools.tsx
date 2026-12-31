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
const TRY_AGAIN = "That did not work. Please try again.";

/**
 * The quiet links on a card in My Cards that change the card itself. Delete asks once, in the row, then the server decides:
 * the buyer is told in words why a card stays, and a card that is gone already counts as deleted.
 * `who` names the card for a screen reader, because every row has the same links.
 */
export function CardTools({ cardId, who, canDelete }: { cardId: string; who: string; canDelete: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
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

  if (!canDelete) return null;
  if (!asking)
    return (
      <button type="button" className="link-button" ref={link} onClick={() => setAsking(true)}>
        Delete<span className="sr-only"> draft for {who}</span>
      </button>
    );
  return (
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
  );
}
