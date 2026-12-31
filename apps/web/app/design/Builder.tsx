"use client";
import { CARD_LIMITS, CATALOG, CardSpec, ageLabelFor, assetPolicy, wordingsFor, EDIT_WINDOW_DAYS, type PackKind, type Price } from "@hbm/spec";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { EditStateDTO } from "../../lib/api";
import { formatMoney } from "../../lib/dashboard";
import { LocalTime } from "../../components/LocalTime";
import { PackPicker } from "../../components/PackPicker";
import { fontWidth } from "@hbm/spec";
import { CollageEditor, MediaBeats } from "./CollageEditor";
import { LockFields } from "./LockFields";
import { Preview } from "./Preview";
import { RepairNotice, type Repair } from "./RepairNotice";
import { Field } from "./fields";
import { DRAFT_KEY, KINDS, applyPicks, applyText, defaultDraft, defaultLetter, draftReducer, emptyCollage, letterFor, loadDraft, picksFromQuery, serializeDraft, textFromQuery, validate, type CollageReward, type Draft, type LetterReward, type PreviewMode } from "./draft";
import { useAssetCleanup } from "./useAssetCleanup";
import { checkoutBlock, requestCheckout } from "./checkout";
import { SaveBadge } from "./SaveBadge";
import { isWaiting, notSavedReason } from "./saveProblem";
import { rememberVia } from "./saving";
import { blankParts, blankQuestion, focusBox } from "./blank";
import { useCardSave, type SaveStatus } from "./useCardSave";
import { PAY_PARAM, payNext, takePayMarker } from "./payResume";

function forgetLocalDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // blocked storage: nothing to forget
  }
}

const read = (): string | null => {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null; // storage blocked: design without saving
  }
};

/** A card the server loaded for `/design?card=<id>`. Its spec is the source, so `localStorage` is not read. */
export type BuilderCard = { id: string; spec: Draft; rev: string; editState: EditStateDTO };

type Checkout = { kind: "idle" } | { kind: "working" } | { kind: "failed"; message: string } | { kind: "live"; link: string };

/** `price` is worked out on the server from the visitor's country. */
export function Builder({ signedIn, card, price, repair }: { signedIn: boolean; card: BuilderCard | null; price: Price; repair?: Repair }) {
  const [draft, dispatch] = useReducer(draftReducer, card, (c) => c?.spec ?? defaultDraft());
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("party");

  // Load the saved draft after hydration (the server cannot see localStorage), then apply the landing page's picks and text.
  // A card from the server is already in the reducer. Either way the preview waits until here, so its
  // `hb:ready` listener exists before the iframe loads.
  useEffect(() => {
    if (card) return setLoaded(true);
    const query = new URLSearchParams(location.search);
    rememberVia(query);
    // Keep accepting older links that included the greeting in the query.
    const words = location.hash && location.search ? new URLSearchParams(location.hash.slice(1)) : query;
    dispatch({ type: "replace", draft: applyText(applyPicks(loadDraft(read()), picksFromQuery(query)), textFromQuery(words)) });
    setLoaded(true);
  }, [card]);

  // Drop the picks and text from the URL once they are in the draft, so a reload does not apply them again.
  useEffect(() => {
    if (!loaded || card || !location.search) return;
    // The router takes the text after `#` for a place on this page, finds none, and leaves the page scrolled as the last one was.
    if (location.hash) scrollTo({ top: 0, behavior: "instant" });
    history.replaceState(null, "", location.pathname);
  }, [loaded, card]);

  // A card that was read in part stores nothing until the buyer says so. It is not what the server holds, so the first save is a real one.
  const [repaired, setRepaired] = useState(false);

  const result = useMemo(() => validate(draft), [draft]);
  const errors = result.ok ? {} : result.errors;

  // The preview keeps the last valid card while the current one has errors.
  const [lastValid, setLastValid] = useState<CardSpec | null>(null);
  if (result.ok && result.draft !== lastValid) setLastValid(result.draft);

  const save = useCardSave({
    initialId: card?.id ?? null,
    baseline: card && JSON.stringify(card.spec),
    baseRev: card?.rev ?? null,
    readOnly: card?.editState.kind === "closed",
    spec: loaded && result.ok && (!repair || repaired) ? result.draft : null,
    problem: result.ok ? null : notSavedReason(result.errors, ageLabelFor(draft.occasion) ?? "Age"),
    onCreated: forgetLocalDraft,
    ...(repair && { baseline: null }),
  });

  // A repair that is not stored yet has no save on its way for a moment. It must not read as Saved.
  const status: SaveStatus = repair && save.status.kind === "idle" ? { kind: "saving" } : save.status;

  // A card in the account lives on the server. Only a card that is not saved yet lives in this browser.
  useEffect(() => {
    if (!loaded || !result.ok || save.cardId) return;
    try {
      localStorage.setItem(DRAFT_KEY, serializeDraft(result.draft));
    } catch {
      // quota or blocked storage: the draft stays in memory
    }
  }, [loaded, result, save.cardId]);

  const [checkout, setCheckout] = useState<Checkout>({ kind: "idle" });
  // Back from Stripe can show this page exactly as it was left, with the button still saying "Opening checkout…".
  useEffect(() => {
    const shown = (e: PageTransitionEvent) => e.persisted && setCheckout({ kind: "idle" });
    addEventListener("pageshow", shown);
    return () => removeEventListener("pageshow", shown);
  }, []);
  const paidFor = card !== null && card.editState.kind !== "draft"; // already live: nothing to buy

  // Back from signing up or in to pay: the button's own function carries on, once. The marker is set when a signed-out buyer taps
  // the button and is used up here, so a reload or Back cannot start a payment again.
  const [resume, setResume] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (!query.has(PAY_PARAM)) return;
    query.delete(PAY_PARAM);
    history.replaceState(null, "", query.toString() ? `${location.pathname}?${query}` : location.pathname);
    if (takePayMarker()) setResume(true);
  }, []);
  useEffect(() => {
    if (!resume || !loaded) return;
    setResume(false);
    if (signedIn && result.ok && !paidFor) void continueToCheckout();
  }, [resume, loaded]);

  async function continueToCheckout() {
    if (!signedIn) return location.assign(`/sign-up?next=${encodeURIComponent(payNext("/design"))}`); // the draft stays in localStorage and is here when sign-up returns
    setCheckout({ kind: "working" });
    const id = await save.flush(); // checkout charges for the saved card, so save what is on screen first
    if (!id) return setCheckout({ kind: "idle" }); // the save status above the form says why
    const outcome = await requestCheckout(id);
    if (outcome.kind === "redirect") return location.assign(outcome.url);
    if (outcome.kind === "live") return setCheckout(outcome);
    if (outcome.kind === "signed_out") return location.assign(`/sign-in?next=${encodeURIComponent(payNext(`/design?card=${id}`))}`);
    setCheckout(outcome);
  }

  // The first tap on a card with no name or wish, or with the sample letter, asks before it pays. "Pay anyway" is never refused.
  const [asking, setAsking] = useState(false);
  const [waived, setWaived] = useState(""); // what the buyer chose to pay without, so a failed payment does not ask again
  const blank = blankParts(draft);
  const blankKey = blank.map((p) => p.kind).join();
  const askBox = useRef<HTMLDivElement>(null);
  function askThenPay() {
    if (blank.length === 0 || waived === blankKey) return void continueToCheckout();
    setAsking(true); // a second tap while the question shows does not pay: a double tap must not skip it
    askBox.current?.focus();
  }
  function payAnyway() {
    setAsking(false);
    setWaived(blankKey);
    void continueToCheckout();
  }
  function addIt() {
    setAsking(false);
    focusBox(blank[0]!.fieldId);
  }
  useEffect(() => {
    if (asking && blank.length > 0) askBox.current?.focus(); // moves the screen to the question, and a screen reader reads it
  }, [asking, blank.length]);

  // "Pay" on a draft in My Cards opens the card here with `checkout=1`, and the button's own function, question included, takes it from there.
  // The mark leaves the address at once, so a reload or Back does not start it again.
  const [fromDashboard, setFromDashboard] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (query.get("checkout") !== "1") return;
    query.delete("checkout");
    history.replaceState(null, "", query.toString() ? `${location.pathname}?${query}` : location.pathname);
    setFromDashboard(true);
  }, []);
  useEffect(() => {
    if (!fromDashboard || !loaded) return;
    setFromDashboard(false);
    if (signedIn && result.ok && !paidFor) askThenPay();
  }, [fromDashboard, loaded]);

  const { recipient, message, reward } = draft;
  const petName = CATALOG.character.find((c) => c.id === draft.character)?.name.toLowerCase() ?? "pet";
  const discard = useAssetCleanup(save.cardId, save.savedBody);

  // The draft holds a wording only while its occasion has wordings, so a card of another occasion never carries one. The pick waits here for the way back.
  const wordings = wordingsFor(draft.occasion);
  const ageLabel = ageLabelFor(draft.occasion);
  const wordingPick = useRef<string | null>(null);
  const chooseWording = (id: string) => {
    wordingPick.current = id;
    dispatch({ type: "wording", id });
  };
  const choosePack = (kind: PackKind, id: string) => {
    wordingPick.current = draft.wording ?? wordingPick.current;
    dispatch({ type: "pick", kind, id });
    if (kind === "occasion" && wordingPick.current) dispatch({ type: "wording", id: wordingPick.current });
  };

  // Switching the reward must not throw away what the buyer typed or uploaded, so the one switched out is kept for the way back.
  const stash = useRef<{ letter?: LetterReward; collage?: CollageReward }>({});
  const [uploading, setUploading] = useState(false);
  const chooseReward = (kind: Draft["reward"]["kind"]) => {
    if (kind === draft.reward.kind) return;
    if (draft.reward.kind === "letter") stash.current.letter = draft.reward;
    else stash.current.collage = draft.reward;
    dispatch({ type: "reward", reward: kind === "letter" ? (stash.current.letter ? letterFor(stash.current.letter, draft.occasion) : defaultLetter(draft.occasion)) : (stash.current.collage ?? emptyCollage()) });
  };
  const onBusy = useCallback(setUploading, []);
  // Photos and clips are uploaded to a saved card, so a draft that lives only in this browser cannot hold a collage yet.
  // Picking the option as a signed-in buyer saves the draft for them. A signed-out buyer can pick it too, to read what
  // it is and to sign in, and the draft itself stays a letter until they come back with an account.
  const [mediaPicked, setMediaPicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickProblem, setPickProblem] = useState<string | null>(null);
  const mediaSelected = reward.kind === "collage" || (!signedIn && mediaPicked) || saving; // while the draft saves, the pick already shows
  async function chooseMedia() {
    setPickProblem(null);
    if (!signedIn) return setMediaPicked(true);
    if (!save.cardId) {
      const valid = result.ok;
      setSaving(true);
      const id = await save.flush();
      setSaving(false);
      if (!id) return setPickProblem(valid ? "The draft could not be saved, so photos and clips cannot be added yet. Try again." : "Fix the fields marked above first. Your draft is saved to your account when you pick this.");
    }
    chooseReward("collage");
  }
  const chooseLetter = () => {
    setMediaPicked(false);
    setPickProblem(null);
    chooseReward("letter");
  };

  // The one reason the checkout button is grey, said next to it. It is null exactly when the button below is not disabled for these causes.
  const block = checkoutBlock({ loaded, closed: save.closed, uploading, errors, ageLabel: ageLabel ?? "Age" });
  const goTo = (id: string) => {
    const box = document.getElementById(id);
    if (!box) return;
    // On a phone the preview is pinned to the top, and the box's scroll-margin-top keeps it clear of it.
    box.scrollIntoView({ block: matchMedia("(max-width: 899px)").matches ? "start" : "center" });
    box.focus({ preventScroll: true });
  };

  return (
    <main className="page builder">
      {repair && <RepairNotice repair={repair} repaired={repaired} onRepair={() => setRepaired(true)} canSave={loaded && result.ok} paid={paidFor} status={save.status} />}
      {loaded && lastValid && <Preview spec={lastValid} mode={mode} onMode={setMode} badge={signedIn && save.cardId && (!repair || repaired) && <SaveBadge status={status} />} />}

      <form className="form" onSubmit={(e) => e.preventDefault()} noValidate>
        <h1 className="form-title">Design your card</h1>
        {(!repair || repaired) && <AccountBar signedIn={signedIn} card={card} cardId={save.cardId} status={status} canSave={loaded && result.ok} onSave={save.saveNew} />}

        {/* Off until the draft is in: loading it replaces the form, so anything typed before that would be lost. */}
        <fieldset className="form-body" disabled={!loaded || save.closed}>
          <div className="pickers">
            {KINDS.map((kind) => (
              <PackPicker key={kind} kind={kind} group="design" value={draft[kind]} onChange={(id) => choosePack(kind, id)} />
            ))}
          </div>

          {wordings.length > 0 && (
            <fieldset className="group">
              <legend>Greeting</legend>
              <div className="choice" role="radiogroup" aria-label="Greeting">
                {wordings.map((w) => (
                  <div key={w.id} className="choice-option">
                    <label>
                      <input type="radio" name="wording" checked={(draft.wording ?? wordings[0]!.id) === w.id} aria-describedby={`wording-${w.id}-hint`} onChange={() => chooseWording(w.id)} /> {w.name}
                    </label>
                    <p id={`wording-${w.id}-hint`} className="choice-hint">
                      {w.hint}
                    </p>
                  </div>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="group">
            <legend>For</legend>
            <Field id="name" label="Name" error={errors["recipient.name"]} note={`Drawn in the pixel font, in capitals: letters (accents such as José, Zoë and Łukasz are fine), digits and . , ! ? ' - + : / & * ♥. An emoji is drawn too, and takes the room of 3 letters. ${fontWidth(recipient.name)}/${CARD_LIMITS.nameWidth}`}>
              {(props) => <input {...props} type="text" autoComplete="off" value={recipient.name} onChange={(e) => dispatch({ type: "name", name: e.target.value })} />}
            </Field>
            {ageLabel !== null && (
              <Field id="age" label={ageLabel} error={errors["recipient.age"]} note="Sets the number of candles.">
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    inputMode="numeric"
                    value={recipient.age ?? ""}
                    onChange={(e) => dispatch({ type: "age", age: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                )}
              </Field>
            )}
          </fieldset>

          <fieldset className="group">
            <legend>Message</legend>
            <Field id="line" label="First words" error={errors["message.line"]} note={`Your ${petName} says this as the party starts. Try an inside joke. ${fontWidth(message.line)}/${CARD_LIMITS.firstWordsWidth}`}>
              {(props) => <input {...props} type="text" autoComplete="off" value={message.line} onChange={(e) => dispatch({ type: "message", field: "line", text: e.target.value })} />}
            </Field>
            <Field id="body" label="Wish" error={errors["message.body"]} note={`${message.body.length}/240`}>
              {(props) => <textarea {...props} rows={3} value={message.body} onChange={(e) => dispatch({ type: "message", field: "body", text: e.target.value })} />}
            </Field>
            <Field id="from" label="From" error={errors["message.from"]}>
              {(props) => <input {...props} type="text" autoComplete="off" value={message.from} onChange={(e) => dispatch({ type: "message", field: "from", text: e.target.value })} />}
            </Field>
          </fieldset>

          <LockFields lock={draft.lock} errors={errors} dispatch={dispatch} />

          <fieldset className="group">
            <legend>Reward</legend>
            <div className="choice" role="radiogroup" aria-label="Reward type">
              <div className="choice-option">
                <label className={uploading ? "disabled" : undefined}>
                  <input type="radio" name="reward" checked={!mediaSelected} disabled={uploading} aria-describedby="reward-letter-hint" onChange={chooseLetter} /> Letter
                </label>
                <p id="reward-letter-hint" className="choice-hint">
                  A few paragraphs they read when the party ends.
                </p>
              </div>
              <div className="choice-option">
                <label className={saving ? "disabled" : undefined}>
                  <input type="radio" name="reward" checked={mediaSelected} disabled={saving} aria-describedby="reward-media-hint" onChange={() => void chooseMedia()} /> Photos &amp; clips
                </label>
                <p id="reward-media-hint" className="choice-hint">
                  Hide up to {assetPolicy.maxItemsPerCard} photos and short clips. They unlock at the end, and the recipient can save them.
                </p>
              </div>
            </div>
            {saving && (
              <p className="note" role="status">
                Saving your draft to your account…
              </p>
            )}
            {pickProblem && (
              <p className="field-error" role="alert">
                {pickProblem}
              </p>
            )}
            {mediaSelected ? (
              reward.kind === "collage" && save.cardId ? (
                <CollageEditor cardId={save.cardId} reward={reward} dispatch={dispatch} onRemove={discard} onBusy={onBusy} />
              ) : !signedIn ? (
                <div className="media-gate">
                  <MediaBeats />
                  <p className="note">Photos and clips are kept in your account, so sign in first. Your draft stays right here.</p>
                  <div className="media-gate-actions">
                    <Link className="btn btn-pink" href="/sign-in?next=/design">
                      Sign in
                    </Link>
                    <Link className="btn" href="/sign-up?next=/design">
                      Sign up
                    </Link>
                  </div>
                </div>
              ) : null
            ) : reward.kind === "letter" ? (
              <>
                {reward.paragraphs.map((text, i) => (
                  <Field key={i} id={`paragraph-${i}`} label={`Paragraph ${i + 1}`} error={errors[`reward.paragraphs.${i}`]}>
                    {(props) => (
                      <>
                        <textarea {...props} rows={3} value={text} onChange={(e) => dispatch({ type: "paragraph", index: i, text: e.target.value })} />
                        {reward.paragraphs.length > 1 && (
                          <button type="button" className="btn" onClick={() => dispatch({ type: "removeParagraph", index: i })}>
                            Remove paragraph {i + 1}
                          </button>
                        )}
                      </>
                    )}
                  </Field>
                ))}
                <button type="button" className="btn" disabled={reward.paragraphs.length >= CARD_LIMITS.paragraphs} onClick={() => dispatch({ type: "addParagraph" })}>
                  Add paragraph
                </button>
                <Field id="sign" label="Sign-off" error={errors["reward.sign"]}>
                  {(props) => <input {...props} type="text" autoComplete="off" value={reward.sign} onChange={(e) => dispatch({ type: "sign", sign: e.target.value })} />}
                </Field>
              </>
            ) : null}
          </fieldset>
        </fieldset>

        {!paidFor && (!repair || repaired) && (
          <>
            <button type="button" className="btn btn-big btn-pink" disabled={!loaded || !result.ok || save.closed || uploading || checkout.kind === "working"} aria-describedby="checkout-note" onClick={askThenPay}>
              {checkout.kind === "working" ? "Opening checkout…" : "Continue to checkout"}
            </button>
            {block && (
              <div id="checkout-why" className="checkout-why" role="status">
                <p className={block.wait ? "note" : "field-error"}>{block.text}</p>
                {block.fieldId && (
                  <button type="button" className="btn" onClick={() => goTo(block.fieldId!)}>
                    {block.goTo}
                  </button>
                )}
              </div>
            )}
            <p id="checkout-note" className="note">
              {formatMoney(price.amountCents, price.currency)}, paid once. You get a permanent link to your card, and {EDIT_WINDOW_DAYS} days after you pay to edit it.
            </p>
            {checkout.kind === "failed" && (
              <p className="field-error" role="alert">
                {checkout.message}
              </p>
            )}
            {asking && blank.length > 0 && (
              <div ref={askBox} className="checkout-ask" tabIndex={-1} role="group" aria-labelledby="checkout-ask-text">
                <p id="checkout-ask-text">{blankQuestion(blank)}</p>
                <div className="checkout-ask-actions">
                  <button type="button" className="btn" onClick={addIt}>
                    Add it
                  </button>
                  <button type="button" className="btn" onClick={payAnyway}>
                    Pay anyway
                  </button>
                </div>
              </div>
            )}
            {checkout.kind === "live" && (
              <p className="note" role="status">
                This card is already paid for. <a href={checkout.link}>Open its link</a>, or see it in <Link href="/dashboard">your cards</Link>.
              </p>
            )}
          </>
        )}
      </form>
    </main>
  );
}

function statusText(status: SaveStatus): string {
  switch (status.kind) {
    case "idle":
    case "saved":
      return "Saved to your account";
    case "saving":
      return "Saving…";
    case "failed":
      return status.message;
    case "closed":
      return "This card is final: its edit window has ended, so it can't be changed.";
    case "changed":
      return "This card was changed in another tab. What you see here is not saved.";
  }
}

/** Where this card lives, and what the buyer can do about it. */
function AccountBar({ signedIn, card, cardId, status, canSave, onSave }: { signedIn: boolean; card: BuilderCard | null; cardId: string | null; status: SaveStatus; canSave: boolean; onSave: () => void }) {
  if (!signedIn) {
    return (
      <p className="note">
        Your draft stays in this browser. <Link href="/sign-in?next=/design">Sign in</Link> or <Link href="/sign-up?next=/design">sign up</Link> to save it to your account.
      </p>
    );
  }
  if (!cardId) {
    return (
      <div className="account-bar">
        <p className="note">This draft is only in this browser.</p>
        <button type="button" className="btn btn-pink" disabled={!canSave || status.kind === "saving"} onClick={onSave}>
          Save to my account
        </button>
        {status.kind === "failed" && <p className="field-error" role="alert">{status.message}</p>}
      </div>
    );
  }
  return (
    <div className={status.kind === "changed" ? "account-bar changed" : "account-bar"}>
      <p className={`save-status ${status.kind}${status.kind === "failed" && isWaiting(status.message) ? " waiting" : ""}`} role={status.kind === "changed" ? "alert" : "status"}>
        {statusText(status)}
      </p>
      {status.kind === "changed" && (
        <button type="button" className="btn" onClick={() => location.reload()}>
          Load the newest version
        </button>
      )}
      {card?.editState.kind === "open" && status.kind !== "closed" && <p className="note">You can edit this card until <LocalTime iso={card.editState.until} time />.</p>}
    </div>
  );
}
