"use client";
import { MAX_ANSWER_LENGTH, hashAnswer, type Match, type PasswordHash } from "@hbm/spec";
import { useState, type Dispatch } from "react";
import { Field } from "./fields";
import type { Action, Draft, FieldErrors } from "./draft";

/**
 * What the day does, which is only to change the words on the lock screen. The engine (lock.js) shows no lock at all without a
 * password, so the day is never seen then, and with a password the key opens the card before the day too.
 */
function opensOnNote(hasPassword: boolean, hasDate: boolean): string {
  if (!hasPassword) return hasDate ? "This day is not shown: the lock screen only shows with a password. The card opens right away." : "Needs a password. The lock screen then shows this day. It does not keep the card shut.";
  return hasDate ? "The lock screen shows this day. It does not keep the card shut: anyone with the password can open it before then." : "Pick a day to show on the lock screen. It does not keep the card shut: anyone with the password can open it before then.";
}

/**
 * The lock: password, hint and date. The plain answer lives only in this component's state while the buyer types. It becomes a hash
 * on every keystroke, and only the hash and the hint reach the draft. After a reload the draft
 * has no answer to show, so the form says "set" and offers "change password".
 */
export function LockFields({ lock, errors, dispatch }: { lock: Draft["lock"]; errors: FieldErrors; dispatch: Dispatch<Action> }) {
  const { password } = lock;
  const [answer, setAnswer] = useState("");
  const [match, setMatch] = useState<Match>(password?.match ?? "exact");
  // The password being changed. The card keeps it until the box holds a usable new one. Null while making a first password.
  const [previous, setPrevious] = useState<Draft["lock"]["password"]>(null);
  const [problem, setProblem] = useState<string>();

  const apply = (nextAnswer: string, nextMatch: Match) => {
    setAnswer(nextAnswer);
    setMatch(nextMatch);
    setProblem(undefined);
    // Every keystroke reaches the card, so a box with no usable answer must put the old password back, not leave a half-typed one.
    let hash: PasswordHash | null = previous;
    try {
      if (nextAnswer.trim()) hash = hashAnswer(nextAnswer, nextMatch);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
    dispatch({ type: "password", hash });
  };

  const typing = !password || previous !== null || answer !== "";
  return (
    <fieldset className="group">
      <legend>Lock</legend>
      {typing ? (
        <>
          <Field id="password-answer" label={password ? "New password" : "Password (optional)"} error={problem} note="The recipient types this to open the card.">
            {(props) => <input {...props} type="text" autoComplete="off" maxLength={MAX_ANSWER_LENGTH} value={answer} onChange={(e) => apply(e.target.value, match)} />}
          </Field>
          <div className="field">
            <span id="match-label" className="label">
              How strict
            </span>
            <div role="radiogroup" aria-labelledby="match-label" className="choice">
              <label>
                <input type="radio" name="match" checked={match === "exact"} onChange={() => apply(answer, "exact")} /> Exact
              </label>
              <label>
                <input type="radio" name="match" checked={match === "forgiving"} onChange={() => apply(answer, "forgiving")} /> Forgiving
              </label>
            </div>
            <p className="note">Forgiving ignores case, spaces and punctuation, and accepts extra words, so "coconuts" opens "coconut".</p>
          </div>
        </>
      ) : (
        <p className="field">
          Password is set ({password.match}).{" "}
          <button type="button" className="btn" onClick={() => setPrevious(password)}>
            Change password
          </button>
        </p>
      )}
      {password && (
        <>
          <Field id="password-hint" label="Hint" error={errors["lock.password.hint"]} note="Shown to the recipient on the key box.">
            {(props) => <input {...props} type="text" value={password.hint} onChange={(e) => dispatch({ type: "hint", hint: e.target.value })} />}
          </Field>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setAnswer("");
              setPrevious(null);
              setProblem(undefined);
              dispatch({ type: "password", hash: null });
            }}
          >
            Remove password
          </button>
        </>
      )}
      <Field id="opens-on" label="Opens on (optional)" error={errors["lock.opensOn"]} note={opensOnNote(Boolean(password), lock.opensOn !== null)}>
        {(props) => <input {...props} type="date" value={lock.opensOn ?? ""} onChange={(e) => dispatch({ type: "opensOn", date: e.target.value || null })} />}
      </Field>
    </fieldset>
  );
}
