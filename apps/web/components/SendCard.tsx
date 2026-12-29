"use client";
import { useEffect, useState } from "react";

const WORDS = "I made you a card you can play.";

/**
 * The ways a buyer sends a live card: copy the link, the device's own share menu, or their own email app. All three send from the
 * buyer, so we never see who gets it. `path` is `/c/<slug>`, and the origin is the one the buyer is on.
 */
export function SendCard({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState<string | null>(null); // known only in the browser, as is whether it can share
  useEffect(() => setUrl(new URL(path, location.origin).href), [path]);

  return (
    <>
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
      {url && typeof navigator.share === "function" && (
        <button type="button" className="btn" onClick={() => void navigator.share({ text: WORDS, url }).catch(() => {}) /* they closed the menu */}>
          Share
        </button>
      )}
      {url && (
        <a className="btn" href={`mailto:?subject=${encodeURIComponent("I made you a card")}&body=${encodeURIComponent(`${WORDS} Open it here:\r\n\r\n${url}\r\n`)}`}>
          Email it
        </a>
      )}
    </>
  );
}
