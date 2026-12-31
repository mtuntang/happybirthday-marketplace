"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "../lib/auth-client";
import { DRAFT_KEY } from "../lib/draft-key";

/** Who the unsaved card in this browser is for, or null when there is none worth asking about. */
function unsavedCardFor(): string | null {
  try {
    const name: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null")?.recipient?.name;
    return typeof name === "string" && name !== "" ? name : null;
  } catch {
    return null; // blocked storage or a broken draft
  }
}

function forgetDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // blocked storage: nothing was kept
  }
}

/** The header's right side when signed in. */
export function UserMenu({ name }: { name: string }) {
  const router = useRouter();
  return (
    <>
      <Link href="/dashboard">My Cards</Link>
      <span className="who">{name}</span>
      <button
        type="button"
        className="btn"
        onClick={async () => {
          const name = unsavedCardFor();
          if (name !== null && !confirm(`Your card for ${name} is not saved to your account. Sign out and delete it?`)) return;
          const { error } = await authClient.signOut();
          if (!error) forgetDraft(); // the next person at this computer must not see it
          router.push("/");
          router.refresh();
        }}
      >
        Sign out
      </button>
    </>
  );
}
