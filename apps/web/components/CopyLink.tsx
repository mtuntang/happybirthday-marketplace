"use client";
import { useState } from "react";

/** Copies the card's full link. `path` is `/c/<slug>`, and the origin is the one the buyer is on. */
export function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, location.origin).href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false); // clipboard blocked: the link is shown beside the button to copy by hand
        }
      }}
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}
