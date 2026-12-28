"use client";
import type { CardSpec } from "@hbm/spec";
import { useCallback, useEffect, useRef, useState } from "react";
import { createCard, updateCard, type SaveOutcome } from "./saving";

export const AUTOSAVE_MS = 800;

/** What the save indicator shows. `closed` is final: the edit window ended. */
export type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "failed"; message: string } | { kind: "closed" };

const statusOf = (outcome: SaveOutcome): SaveStatus =>
  outcome.kind === "saved" ? { kind: "saved" } : outcome.kind === "closed" ? { kind: "closed" } : outcome.kind === "signed_out" ? { kind: "failed", message: "You are signed out. Sign in again to keep saving." } : outcome;

/**
 * Keeps one card in sync with the server. `spec` is the builder's current valid spec, or null while the
 * form has errors, which is the same gate the preview uses. With a `cardId`, every change to `spec`
 * is saved after a pause. Without one, `saveNew` creates the card and adopts its id.
 * `baseline` is the spec the server already has, so loading a card does not save it again.
 */
export function useCardSave({ initialId, baseline, readOnly, spec, onCreated }: { initialId: string | null; baseline: string | null; readOnly: boolean; spec: CardSpec | null; onCreated: () => void }) {
  const [cardId, setCardId] = useState(initialId);
  const [status, setStatus] = useState<SaveStatus>(readOnly ? { kind: "closed" } : { kind: "idle" });
  const body = spec && JSON.stringify(spec);

  const saved = useRef(baseline); // what the server has
  const [savedBody, setSavedBody] = useState(baseline); // the same, for the effects that follow it
  const latest = useRef(body); // what the form has
  latest.current = body;
  const queue = useRef<Promise<void>>(Promise.resolve()); // one request at a time, so saves land in order

  useEffect(() => {
    if (!cardId || status.kind === "closed") return;
    // The form got an error before the last edit was sent, so that edit is not on its way any more.
    if (!spec || !body) return setStatus((s) => (s.kind === "saving" ? { kind: "failed", message: "Not saved yet. Fix the marked fields first." } : s));
    if (body !== saved.current) setStatus({ kind: "saving" });
    const timer = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        // The server has this text already: a `flush` saved it, or the buyer undid the edit. Checked here and not
        // before the pause, because an earlier save can still be on its way and land the undone text.
        if (saved.current === body) {
          if (latest.current === body) setStatus((s) => (s.kind === "idle" || s.kind === "closed" ? s : { kind: "saved" }));
          return;
        }
        const outcome = await updateCard(cardId, spec);
        if (outcome.kind === "saved") {
          saved.current = body;
          setSavedBody(body);
        }
        // A newer edit is waiting, so its own save will report. Say nothing about this one.
        if (latest.current !== body) return;
        setStatus(statusOf(outcome));
      });
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
    // `spec` is the value behind `body`, so `body` alone decides when to run.
  }, [cardId, body]);

  /** Create the card from the current spec and move the URL to it. Gives its id, or null after showing why it could not. */
  const createNow = useCallback(async (): Promise<string | null> => {
    if (!spec || !body) return null;
    setStatus({ kind: "saving" });
    const outcome = await createCard(spec);
    if (outcome.kind !== "created") {
      setStatus(statusOf(outcome));
      return null;
    }
    saved.current = body;
    setSavedBody(body);
    setCardId(outcome.id);
    setStatus({ kind: "saved" });
    history.replaceState(null, "", `/design?card=${encodeURIComponent(outcome.id)}`);
    onCreated();
    return outcome.id;
  }, [spec, body, onCreated]);

  // "Save" and then "Continue to checkout" before the first answer is back must share one card, not make two.
  const creating = useRef<Promise<string | null> | null>(null);
  const create = useCallback(() => (creating.current ??= createNow().finally(() => void (creating.current = null))), [createNow]);

  const saveNew = useCallback(async () => void (await create()), [create]);

  /**
   * Make the server's copy equal the form's now, without waiting for the autosave pause, and give the
   * card's id. Checkout charges for what the server holds, so it must hold what the buyer sees.
   * Null when the form has errors or the save failed, with the reason shown in `status`.
   */
  const flush = useCallback(async (): Promise<string | null> => {
    if (!spec || !body) return null;
    const id = cardId ?? (await create());
    if (!id) return null;
    let ok = true;
    queue.current = queue.current.then(async () => {
      if (saved.current === body) return;
      const outcome = await updateCard(id, spec);
      if (outcome.kind === "saved") {
        saved.current = body;
        setSavedBody(body); // the asset cleanup follows the saved card
      } else ok = false;
      setStatus(statusOf(outcome));
    });
    await queue.current;
    return ok ? id : null;
  }, [spec, body, cardId, create]);

  return { cardId, status, saveNew, flush, savedBody, closed: status.kind === "closed" };
}
