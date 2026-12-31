"use client";
import type { CardSpec } from "@hbm/spec";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkRevision, createCard, updateCard, type SaveOutcome } from "./saving";

export const AUTOSAVE_MS = 800;

/** What the save indicator shows. `closed` is final: the edit window ended. `changed` stops saving until the page is loaded again: another tab saved the card. */
export type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "failed"; message: string } | { kind: "closed" } | { kind: "changed" };

const statusOf = (outcome: SaveOutcome): SaveStatus =>
  outcome.kind === "saved" ? { kind: "saved" } : outcome.kind === "closed" ? { kind: "closed" } : outcome.kind === "changed" ? { kind: "changed" } : outcome.kind === "signed_out" ? { kind: "failed", message: "You are signed out. Sign in again to keep saving." } : outcome;

/**
 * Keeps one card in sync with the server. `spec` is the builder's current valid spec, or null while the
 * form has errors, which is the same gate the preview uses. With a `cardId`, every change to `spec`
 * is saved after a pause. Without one, `saveNew` creates the card and adopts its id.
 * `baseline` is the spec the server already has, so loading a card does not save it again, and `baseRev` is its revision.
 * `problem` is why `spec` is null (the form's first error, in words), and is the status for as long as it is there.
 * Every save names the revision this tab last saw, so a card saved from another tab is refused and not overwritten (`changed`).
 */
export function useCardSave({ initialId, baseline, baseRev, readOnly, spec, problem, onCreated }: { initialId: string | null; baseline: string | null; baseRev: string | null; readOnly: boolean; spec: CardSpec | null; problem: string | null; onCreated: () => void }) {
  const [cardId, setCardId] = useState(initialId);
  const [status, setStatus] = useState<SaveStatus>(readOnly ? { kind: "closed" } : { kind: "idle" });
  const body = spec && JSON.stringify(spec);

  const saved = useRef(baseline); // what the server has
  const rev = useRef(baseRev); // its revision, as this tab last saw it
  const unsure = useRef<{ spec: CardSpec; body: string } | null>(null); // a save whose answer got lost: the server may hold it
  const stopped = useRef(false); // another tab saved the card: nothing from this tab goes out any more
  const [savedBody, setSavedBody] = useState(baseline); // the same, for the effects that follow it
  const latest = useRef(body); // what the form has
  latest.current = body;
  const markSaved = useCallback((body: string) => {
    saved.current = body;
    setSavedBody(body);
  }, []);

  /**
   * Make the server's copy of the card equal `body`, and give whether it is. One request at a time, so saves land in order.
   * An undone edit needs no save, except with `verify`: checkout charges for what the server holds, so it asks the server first.
   * A save whose answer got lost goes out again before a newer one. The server takes the same content twice, and its answer gives
   * the revision to build on. Without that, this tab's own save would look like one from another tab.
   */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const persist = useCallback((id: string, spec: CardSpec, body: string, verify = false): Promise<boolean> => {
    const done = queue.current.then(async () => {
      if (stopped.current) return false;
      let outcome: SaveOutcome = { kind: "saved" };
      const lost = unsure.current;
      if (lost && lost.body !== body) {
        outcome = await updateCard(id, lost.spec, rev.current);
        if (outcome.kind === "saved") {
          if (outcome.rev) rev.current = outcome.rev;
          markSaved(lost.body);
        }
      }
      if (outcome.kind !== "changed" && !(outcome.kind === "failed" && outcome.unsure)) {
        outcome = saved.current === body ? (verify ? await checkRevision(id, rev.current) : { kind: "saved" }) : await updateCard(id, spec, rev.current);
        if (outcome.kind === "failed" && outcome.unsure) unsure.current = { spec, body };
      }
      if (outcome.kind === "changed") {
        stopped.current = true;
        setStatus({ kind: "changed" }); // even when the form has moved on: no later save is coming to say it
        return false;
      }
      if (outcome.kind === "saved") {
        if (outcome.rev) rev.current = outcome.rev;
        unsure.current = null;
        markSaved(body);
      }
      // When the form has moved on, the save of the newer edit reports instead.
      if (latest.current === body) setStatus((s) => (s.kind === "closed" ? s : statusOf(outcome)));
      return outcome.kind === "saved";
    });
    queue.current = done;
    return done;
  }, [markSaved]);

  useEffect(() => {
    if (!cardId || status.kind === "closed" || status.kind === "changed") return;
    // The form has an error, so the last edit is not on its way. `shown` says so, whatever the status was before.
    if (!spec || !body) return;
    if (body !== saved.current) setStatus({ kind: "saving" });
    // Even an undone edit goes through the pause and the queue: an earlier save can still be on its way and land the undone text.
    const timer = setTimeout(() => void persist(cardId, spec, body), AUTOSAVE_MS);
    return () => clearTimeout(timer);
    // `spec` is the value behind `body`, so `body` alone decides when to run.
  }, [cardId, body, persist]);

  /** Create the card from the current spec and move the URL to it. Gives its id, or null after showing why it could not. */
  const createNow = useCallback(async (): Promise<string | null> => {
    if (!spec || !body) return null;
    setStatus({ kind: "saving" });
    const outcome = await createCard(spec);
    if (outcome.kind !== "created") {
      setStatus(statusOf(outcome));
      return null;
    }
    markSaved(body);
    rev.current = outcome.rev;
    setCardId(outcome.id);
    setStatus({ kind: "saved" });
    history.replaceState(null, "", `/design?card=${encodeURIComponent(outcome.id)}`);
    onCreated();
    return outcome.id;
  }, [spec, body, onCreated, markSaved]);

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
    return id && (await persist(id, spec, body, true)) ? id : null;
  }, [spec, body, cardId, create, persist]);

  // While the form has errors, the latest change is not saved, so the page must never say Saved or Saving. Only the end of editing and another tab's save say more.
  const shown: SaveStatus = problem && status.kind !== "closed" && status.kind !== "changed" ? { kind: "failed", message: problem } : status;

  return { cardId, status: shown, saveNew, flush, savedBody, closed: status.kind === "closed", changed: status.kind === "changed" };
}
