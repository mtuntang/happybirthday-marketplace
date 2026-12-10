"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "../lib/auth-client";

/** The header's right side when signed in. */
export function UserMenu({ name }: { name: string }) {
  const router = useRouter();
  return (
    <>
      <Link href="/dashboard">My cards</Link>
      <span className="who">{name}</span>
      <button
        type="button"
        className="btn"
        onClick={async () => {
          await authClient.signOut();
          router.push("/");
          router.refresh();
        }}
      >
        Sign out
      </button>
    </>
  );
}
