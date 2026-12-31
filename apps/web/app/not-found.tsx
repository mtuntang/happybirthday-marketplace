import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

/** For an address with no page, and for a card that is not in the signed-in account. It must not say which of the two it is. */
export default function NotFound() {
  return (
    <main className="page">
      <h1 className="form-title">We can&apos;t find that page</h1>
      <p className="lede">Check the address for a typing mistake. If you are looking for a card you made, sign in with the account you made it with.</p>
      <p className="page-links">
        <Link href="/dashboard" className="btn btn-pink">
          Go to My Cards
        </Link>
        <Link href="/" className="btn">
          Go to the homepage
        </Link>
      </p>
    </main>
  );
}
