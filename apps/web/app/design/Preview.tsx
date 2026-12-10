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

  // The engine focuses its own start button while it boots, and every edit reboots it, which would pull
  // focus out of the field the buyer is typing in. While it boots (until `HB.game`, set by party.js, the
  // last script, exists), give focus back to the last control outside the preview the moment the iframe
  // takes it. That runs in the same task as the engine's `focus()` call, so no keystroke falls in between.
  const field = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement && e.target !== frame.current) field.current = e.target;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  const [bootedFor, setBootedFor] = useState<string | null>(null);
  const booting = bootedFor !== payload;
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const running = Boolean((frame.current?.contentWindow as (Window & { HB?: { game?: unknown } }) | null | undefined)?.HB?.game);
      if (running) setBootedFor(payload);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [payload]);
  useEffect(() => {
    if (!booting) return;
    // The window loses focus when the iframe takes it. `activeElement` is the iframe once that settles.
    const onBlur = () =>
      queueMicrotask(() => {
        if (document.activeElement === frame.current && field.current?.isConnected) field.current.focus({ preventScroll: true });
      });
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [booting]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type !== "hb:ready") return;
      frame.current.contentWindow?.postMessage({ type: "hb:spec", spec: JSON.parse(payload) }, location.origin);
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
