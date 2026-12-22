"use client";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { Field } from "../app/design/fields";
import { authClient } from "../lib/auth-client";

type Result = { error: { message?: string | undefined } | null };

/** The shell both steps share: a title, one group, an error line, a button, and `done` in place of the form once it worked. */
function Step({ title, legend, button, done, send, children }: { title: string; legend: string; button: string; done: ReactNode; send: (form: FormData) => Promise<Result>; children: ReactNode }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState("busy");
    setError(undefined);
    const { error } = await send(form);
    if (error) setError(error.message ?? "Something went wrong. Try again.");
    setState(error ? "idle" : "done");
  }

  return (
    <form className="form auth-form" onSubmit={submit}>
      <h1 className="form-title">{title}</h1>
      {state === "done" ? (
        <p className="lede" role="status">
          {done}
        </p>
      ) : (
        <fieldset className="group">
          <legend>{legend}</legend>
          {children}
          <p className="field-error" role="alert">
            {error}
          </p>
          <button type="submit" className="btn btn-pink" disabled={state === "busy"}>
            {button}
          </button>
        </fieldset>
      )}
      <p className="note">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}

export function ForgotPassword() {
  return (
    <Step
      title="Forgot your password?"
      legend="Reset it"
      button="Email me a link"
      done="If that email has an account, a link is on its way. It works for an hour."
      send={(form) => authClient.requestPasswordReset({ email: String(form.get("email") ?? "").trim(), redirectTo: "/reset-password" })}
    >
      <Field id="email" label="Email">
        {(props) => <input {...props} name="email" type="text" inputMode="email" autoComplete="email" required />}
      </Field>
    </Step>
  );
}

export function NewPassword({ token }: { token: string }) {
  return (
    <Step
      title="Choose a new password"
      legend="New password"
      button="Save password"
      done="Your password is changed. Sign in with the new one."
      send={(form) => authClient.resetPassword({ token, newPassword: String(form.get("password") ?? "") })}
    >
      <Field id="password" label="Password" note="At least 8 characters.">
        {(props) => <input {...props} name="password" type="password" autoComplete="new-password" required />}
      </Field>
    </Step>
  );
}
