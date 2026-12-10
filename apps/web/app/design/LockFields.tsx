"use client";
import { hashAnswer, type Match } from "@hbm/spec";
import { useState, type Dispatch } from "react";
import { Field } from "./fields";
import type { Action, Draft, FieldErrors } from "./draft";

/**
 * The lock: password, hint and date. The plain answer lives only in this component's state while the buyer types. It becomes a hash
 * on every keystroke, and only the hash and the hint reach the draft. After a reload the draft
 * has no answer to show, so the form says "set" and offers "change password".
 */
export function LockFields({ lock, errors, dispatch }: { lock: Draft["lock"]; errors: FieldErrors; dispatch: Dispatch<Action> }) {
  const { password } = lock;
  const [answer, setAnswer] = useState("");
  const [match, setMatch] = useState<Match>(password?.match ?? "exact");
  const [changing, setChanging] = useState(false);
  const [problem, setProblem] = useState<string>();

  const apply = (nextAnswer: string, nextMatch: Match) => {
    setAnswer(nextAnswer);
    setMatch(nextMatch);
    setProblem(undefined);
    if (!nextAnswer.trim()) {
      // Clearing the box while making a new password removes it. While changing one, keep the old.
      if (!changing) dispatch({ type: "password", hash: null });
      return;
    }
    try {
      dispatch({ type: "password", hash: hashAnswer(nextAnswer, nextMatch) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };

  const typing = !password || changing || answer !== "";
  return (
    <fieldset className="group">
      <legend>Lock</legend>
      {typing ? (
        <>
          <Field id="password-answer" label={password ? "New password" : "Password (optional)"} error={problem} note="The recipient types this to open the card.">
            {(props) => <input {...props} type="text" autoComplete="off" value={answer} onChange={(e) => apply(e.target.value, match)} />}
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
          <button type="button" className="btn" onClick={() => setChanging(true)}>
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
              setChanging(false);
              dispatch({ type: "password", hash: null });
            }}
          >
            Remove password
          </button>
        </>
      )}
      <Field id="opens-on" label="Opens on (optional)" error={errors["lock.opensOn"]} note="Only changes the lock screen's wording. The password opens the card.">
        {(props) => <input {...props} type="date" value={lock.opensOn ?? ""} onChange={(e) => dispatch({ type: "opensOn", date: e.target.value || null })} />}
      </Field>
    </fieldset>
  );
}
