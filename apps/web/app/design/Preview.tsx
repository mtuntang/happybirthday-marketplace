"use client";
import type { CardSpec } from "@hbm/spec";
import { useEffect, useRef, useState } from "react";
import { previewSpec, type PreviewMode } from "./draft";

const DEBOUNCE_MS = 400;

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * The real engine in an iframe. `spec` must already pass parseCardSpec. The engine has no teardown,
 * so a changed spec reloads the iframe: `key` is the payload, and the engine's `hb:ready` message is
 * answered with `hb:spec` (see apps/web/public/play/js/boot.js).
 */
export function Preview({ spec, mode, onMode }: { spec: CardSpec; mode: PreviewMode; onMode: (mode: PreviewMode) => void }) {
  const canLock = spec.lock.password !== null;
  const shown: PreviewMode = canLock ? mode : "party";

  const settled = useDebounced(JSON.stringify(spec), DEBOUNCE_MS);
  const payload = JSON.stringify(previewSpec(JSON.parse(settled) as CardSpec, shown));

  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "hb:ready") frame.current?.contentWindow?.postMessage({ type: "hb:spec", spec: JSON.parse(payload) }, location.origin);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [payload]);

  return (
    <section className="preview" aria-label="Live preview">
      <div className="preview-bar" role="group" aria-label="Preview screen">
        <button type="button" className="btn" aria-pressed={shown === "party"} onClick={() => onMode("party")}>
          Party
        </button>
        <button type="button" className="btn" aria-pressed={shown === "lock"} disabled={!canLock} onClick={() => onMode("lock")}>
          Lock screen
        </button>
      </div>
      <iframe key={payload} ref={frame} className="preview-frame" title="Live card preview" src="/play/?preview" />
      <p className="note">{canLock ? "Party skips the lock so you can see the card without typing the password." : "Set a password to preview the lock screen."}</p>
    </section>
  );
}
