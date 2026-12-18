"use client";
import { Field } from "../app/design/fields";
import type { FieldErrors, Words } from "../app/design/draft";

/**
 * The landing page's "make it theirs" island: the recipient's name and a wish. The parent owns the text and its
 * validation (`textDraft`), so a bad character shows the same message here as in the builder.
 */
export function MakeItTheirs({ text, errors, onChange, onWishCard }: { text: Words; errors: FieldErrors; onChange: (text: Words) => void; onWishCard: () => void }) {
  return (
    <fieldset className="picker make-theirs">
      <legend>Make it theirs</legend>
      <div className="theirs-fields">
        <Field id="landing-name" label="Their name" error={errors["recipient.name"]} note="Letters, digits and . , ! ? ' - + : / & * ♥">
          {(props) => <input {...props} type="text" autoComplete="off" placeholder="Mia" value={text.name} onChange={(e) => onChange({ ...text, name: e.target.value })} />}
        </Field>
        <Field id="landing-message" label="A few words for them" error={errors["message.body"]} note={`${text.message.length}/240`}>
          {(props) => <textarea {...props} rows={3} placeholder="Happy birthday! Save me a slice." value={text.message} onChange={(e) => onChange({ ...text, message: e.target.value })} />}
        </Field>
      </div>
      <div className="theirs-wish">
        <button type="button" className="btn btn-pink" onClick={onWishCard}>
          Open the wish card
        </button>
        <p className="note">Their name is in the title and the speech bubbles. Your words open on the wish card after the candles go out. Add photos and GIFs in the builder.</p>
      </div>
    </fieldset>
  );
}
