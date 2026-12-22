import type { Metadata } from "next";
import Link from "next/link";
import { NewPassword } from "../../components/PasswordReset";

// The address holds the reset token, so no request from this page may carry it as `Referer`.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer", robots: { index: false } };

/** Where the emailed link lands: `?token=...`, or `?error=INVALID_TOKEN` when it was used or is too old. */
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <main className="page auth">
      {typeof token === "string" ? (
        <NewPassword token={token} />
      ) : (
        <div className="form auth-form">
          <h1 className="form-title">This link has expired</h1>
          <p className="note">
            A reset link works once, for an hour. <Link href="/forgot-password">Get a new one</Link>
          </p>
        </div>
      )}
    </main>
  );
}
