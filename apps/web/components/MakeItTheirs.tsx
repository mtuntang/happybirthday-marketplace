"use client";
import { useEffect, useState } from "react";
import { Field } from "../app/design/fields";
import type { FieldErrors, Words } from "../app/design/draft";

/**
 * The landing page's "make it theirs" island: the recipient's name and a wish. The parent owns the text and its
 * validation (`textDraft`), so a bad character shows the same message here as in the builder.
 */
export function MakeItTheirs({ text, errors, onChange, onWishCard }: { text: Words; errors: FieldErrors; onChange: (text: Words) => void; onWishCard: () => void }) {
  // Off until React is listening: text typed before that shows in the field but never reaches the card.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <fieldset className="picker make-theirs" disabled={!ready}>
      <legend className="sr-only">Personalize the demo</legend>
      <div className="theirs-fields">
        <Field id="landing-name" label="Their name" error={errors["recipient.name"]}>
          {(props) => <input {...props} type="text" autoComplete="off" placeholder="Mia" value={text.name} onChange={(e) => onChange({ ...text, name: e.target.value })} />}
        </Field>
        <Field id="landing-message" label="Your message" error={errors["message.body"]} note={`${text.message.length}/240`}>
          {(props) => <textarea {...props} rows={2} placeholder="Here’s to another year of adventures together ♥" value={text.message} onChange={(e) => onChange({ ...text, message: e.target.value })} />}
        </Field>
      </div>
      <div className="theirs-wish">
        <button type="button" className="btn btn-pink" onClick={onWishCard}>
          Open the wish card
        </button>
        <p className="note">Preview the message they’ll see when they blow out the candles.</p>
      </div>
    </fieldset>
  );
}
