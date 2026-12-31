"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field } from "../app/design/fields";
import { authClient } from "../lib/auth-client";

type Mode = "sign-in" | "sign-up";

/** One form for both pages. `next` is already checked by `safeNext` on the server. `paying` is a buyer who tapped checkout and is on the way to pay. */
export function AuthForm({ mode, next, paying = false }: { mode: Mode; next: string; paying?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const signUp = mode === "sign-up";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    setBusy(true);
    setError(undefined);
    const { error } = signUp ? await authClient.signUp.email({ email, password, name }) : await authClient.signIn.email({ email, password });
    if (error) {
      setError(error.message ?? "Something went wrong. Try again.");
      setBusy(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  const other = `${signUp ? "/sign-in" : "/sign-up"}${next === "/dashboard" ? "" : `?next=${encodeURIComponent(next)}`}`;

  return (
    <form className="form auth-form" onSubmit={submit}>
      <h1 className="form-title">{signUp ? "Create your account" : "Sign in"}</h1>
      {paying && (
        <p className="note auth-why">
          {signUp ? "Your card is saved. An account keeps it, so you can edit it later and see it in My Cards. You go on to pay right after." : "Your card is saved. Sign in to go on to pay for it."}
        </p>
      )}
      <fieldset className="group">
        <legend>{signUp ? "Sign up" : "Welcome back"}</legend>
        {signUp && (
          <Field id="name" label="Name">
            {(props) => <input {...props} name="name" type="text" autoComplete="name" required />}
          </Field>
        )}
        <Field id="email" label="Email">
          {(props) => <input {...props} name="email" type="text" inputMode="email" autoComplete="email" required />}
        </Field>
        <Field id="password" label="Password" note={signUp ? "At least 8 characters." : undefined}>
          {(props) => <input {...props} name="password" type="password" autoComplete={signUp ? "new-password" : "current-password"} required />}
        </Field>
        <p className="field-error" role="alert">
          {error}
        </p>
        <button type="submit" className="btn btn-pink" disabled={busy}>
          {signUp ? "Create account" : "Sign in"}
        </button>
      </fieldset>
      <p className="note">
        {signUp ? "Already have an account? " : "New here? "}
        <Link href={other} className={paying ? "auth-switch" : undefined}>
          {signUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
      {!signUp && (
        <p className="note">
          <Link href="/forgot-password">Forgot your password?</Link>
        </p>
      )}
    </form>
  );
}
