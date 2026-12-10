"use client";
import { CardSpec } from "@hbm/spec";
import { useEffect, useMemo, useReducer, useState } from "react";
import { PackPicker } from "../../components/PackPicker";
import { LockFields } from "./LockFields";
import { Preview } from "./Preview";
import { Field } from "./fields";
import { DRAFT_KEY, KINDS, MAX_PARAGRAPHS, applyPicks, defaultDraft, draftReducer, loadDraft, picksFromQuery, serializeDraft, validate, type PreviewMode } from "./draft";

const read = (): string | null => {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null; // storage blocked: design without saving
  }
};

export function Builder() {
  const [draft, dispatch] = useReducer(draftReducer, undefined, defaultDraft);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("party");

  // Load the saved draft after hydration (the server cannot see localStorage), then apply the landing page's picks.
  useEffect(() => {
    dispatch({ type: "replace", draft: applyPicks(loadDraft(read()), picksFromQuery(new URLSearchParams(location.search))) });
    setLoaded(true);
  }, []);

  // Drop the picks from the URL once they are in the draft, so a reload does not apply them again.
  useEffect(() => {
    if (loaded && location.search) history.replaceState(null, "", location.pathname);
  }, [loaded]);

  const result = useMemo(() => validate(draft), [draft]);
  const errors = result.ok ? {} : result.errors;

  // The preview keeps the last valid card while the current one has errors.
  const [lastValid, setLastValid] = useState<CardSpec | null>(null);
  if (result.ok && result.draft !== lastValid) setLastValid(result.draft);

  useEffect(() => {
    if (!loaded || !result.ok) return;
    try {
      localStorage.setItem(DRAFT_KEY, serializeDraft(result.draft));
    } catch {
      // quota or blocked storage: the draft stays in memory
    }
  }, [loaded, result]);

  const { recipient, message, reward } = draft;

  return (
    <main className="page builder">
      {loaded && lastValid && <Preview spec={lastValid} mode={mode} onMode={setMode} />}

      <form className="form" onSubmit={(e) => e.preventDefault()} noValidate>
        <h1 className="form-title">Design your card</h1>

        <div className="pickers">
          {KINDS.map((kind) => (
            <PackPicker key={kind} kind={kind} group="design" value={draft[kind]} onChange={(id) => dispatch({ type: "pick", kind, id })} />
          ))}
        </div>

        <fieldset className="group">
          <legend>For</legend>
          <Field id="name" label="Name" error={errors["recipient.name"]} note="Drawn in the pixel font: letters, digits and . , ! ? ' - + : / & * ♥">
            {(props) => <input {...props} type="text" autoComplete="off" value={recipient.name} onChange={(e) => dispatch({ type: "name", name: e.target.value })} />}
          </Field>
          <Field id="age" label="Age (optional)" error={errors["recipient.age"]} note="Sets the number of candles.">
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
        </fieldset>

        <fieldset className="group">
          <legend>Message</legend>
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
            <label>
              <input type="radio" name="reward" checked readOnly /> Letter
            </label>
            <label className="disabled">
              <input type="radio" name="reward" disabled /> Photo collage (coming soon)
            </label>
          </div>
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
          <button type="button" className="btn" disabled={reward.paragraphs.length >= MAX_PARAGRAPHS} onClick={() => dispatch({ type: "addParagraph" })}>
            Add paragraph
          </button>
          <Field id="sign" label="Sign-off" error={errors["reward.sign"]}>
            {(props) => <input {...props} type="text" autoComplete="off" value={reward.sign} onChange={(e) => dispatch({ type: "sign", sign: e.target.value })} />}
          </Field>
        </fieldset>

        <p className="note">Your draft is saved in this browser.</p>
        <button type="button" className="btn btn-big" disabled aria-describedby="checkout-note">
          Continue
        </button>
        <p id="checkout-note" className="note">
          Checkout coming soon
        </p>
      </form>
    </main>
  );
}
