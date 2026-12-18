"use client";
import type { CardSpec } from "@hbm/spec";
import { useEffect, useRef, useState } from "react";
import { DeviceFrame, DeviceSwitch, type Device } from "../../components/DeviceFrame";
import { previewSpec, type PreviewMode } from "./draft";

const DEBOUNCE_MS = 400;
const DISSOLVE_MS = 240;

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

type EngineWindow = Window & { HB?: { game?: unknown; ui?: { openCard: () => void } } };
const isBooted = (frame: HTMLIFrameElement | null | undefined) => Boolean((frame?.contentWindow as EngineWindow | null | undefined)?.HB?.game);

// An ordered dither: the 4 x 4 Bayer matrix at 8 px a cell. Step k shows every cell ranked below k.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let ditherSteps: string[] | null = null;
function dither(): string[] {
  if (ditherSteps) return ditherSteps;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d")!;
  ditherSteps = [2, 4, 6, 8, 10, 12, 14, 16].map((k) => {
    ctx.clearRect(0, 0, 32, 32);
    BAYER.forEach((rank, i) => rank < k && ctx.fillRect((i % 4) * 8, Math.floor(i / 4) * 8, 8, 8));
    return `url(${canvas.toDataURL()})`;
  });
  return ditherSteps;
}

/**
 * The real engine in an iframe. `spec` must already pass parseCardSpec. The engine has no teardown, so a
 * changed spec boots a fresh iframe (`key` is the payload), and the engine's `hb:ready` message is answered
 * with `hb:spec` (see apps/web/public/play/js/boot.js). The card on screen stays put while the next one
 * boots behind it, then the next one dithers in over it, so an edit never blanks the preview.
 */
/** `bare` is the landing page's level window: no screen switch or note, and the engine skips its title screen (`?attract`). */
export function Preview({ spec, mode, onMode, bare = false, wishRequest = 0 }: { spec: CardSpec; mode: PreviewMode; onMode: (mode: PreviewMode) => void; bare?: boolean; wishRequest?: number }) {
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => {
    if (matchMedia("(max-width: 560px)").matches) setDevice("phone");
  }, []);

  const src = bare ? "/play/?preview&attract" : "/play/?preview";
  const canLock = spec.lock.password !== null;
  const shown: PreviewMode = canLock ? mode : "party";

  const latest = JSON.stringify(spec);
  const settled = useDebounced(latest, DEBOUNCE_MS);
  const payload = JSON.stringify(previewSpec(JSON.parse(settled) as CardSpec, shown));

  const [onScreen, setOnScreen] = useState(payload);
  const next = payload === onScreen ? null : payload;
  const stage = useRef<HTMLDivElement>(null);
  const nextFrame = useRef<HTMLIFrameElement>(null);

  // The engine focuses its own start button while it boots, and every edit reboots it, which would pull
  // focus out of the field the buyer is typing in. While it boots (until `HB.game`, set by party.js, the
  // last script, exists), give focus back to the last control outside the preview the moment an iframe
  // takes it. That runs in the same task as the engine's `focus()` call, so no keystroke falls in between.
  const field = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement && e.target.tagName !== "IFRAME") field.current = e.target;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  const [bootedFor, setBootedFor] = useState<string | null>(null);
  const booting = bootedFor !== payload;

  // An immediate click after typing must wait for the new wish, including the dissolve.
  const opened = useRef(0);
  useEffect(() => {
    if (opened.current === wishRequest || booting || next || latest !== settled) return;
    const frame = stage.current?.querySelector("iframe");
    const ui = (frame?.contentWindow as EngineWindow | null)?.HB?.ui;
    if (ui) {
      opened.current = wishRequest;
      ui.openCard();
    }
  }, [wishRequest, booting, next, latest, settled]);

  useEffect(() => {
    let raf = 0;
    let dissolve: Animation | null = null;
    const tick = () => {
      const frame = next === null ? stage.current?.querySelector("iframe") : nextFrame.current;
      if (!isBooted(frame)) return void (raf = requestAnimationFrame(tick));
      setBootedFor(payload);
      if (next === null || !frame) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setOnScreen(next);
      dissolve = frame.animate(
        dither().map((maskImage) => ({ opacity: 1, maskImage })),
        { duration: DISSOLVE_MS, easing: "linear", fill: "forwards" },
      );
      dissolve.onfinish = () => setOnScreen(next);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      dissolve?.cancel();
    };
  }, [payload, next]);
  useEffect(() => {
    if (!booting) return;
    // The window loses focus when an iframe takes it. `activeElement` is that iframe once it settles.
    const onBlur = () =>
      queueMicrotask(() => {
        const active = document.activeElement;
        if (active?.tagName === "IFRAME" && stage.current?.contains(active) && field.current?.isConnected) field.current.focus({ preventScroll: true });
      });
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [booting]);

  // Each iframe gets the spec it was created for, so a late `hb:ready` from the outgoing one stays harmless.
  useEffect(() => {
    const send = (frame: HTMLIFrameElement | undefined) => {
      if (frame?.dataset.payload) frame.contentWindow?.postMessage({ type: "hb:spec", spec: JSON.parse(frame.dataset.payload) }, location.origin);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== "hb:ready") return;
      send([...(stage.current?.querySelectorAll("iframe") ?? [])].find((f) => f.contentWindow === e.source));
    };
    window.addEventListener("message", onMessage);
    // A server-rendered page can load the engine before this listener exists, and then its `hb:ready` is gone.
    // Send the spec now as well. The engine takes the first one it gets and ignores the rest (boot.js).
    stage.current?.querySelectorAll("iframe").forEach(send);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <section className={bare ? "preview level-window" : "preview"} data-device={device} aria-label="Live preview">
      <div className={bare ? "level-bar" : "preview-bar"}>
        {bare ? <span>Live demo</span> : (
          <div className="preview-modes" role="group" aria-label="Preview screen">
            <button type="button" className="btn" aria-pressed={shown === "party"} onClick={() => onMode("party")}>
              Party
            </button>
            <button type="button" className="btn" aria-pressed={shown === "lock"} disabled={!canLock} onClick={() => onMode("lock")}>
              Lock screen
            </button>
          </div>
        )}
        <DeviceSwitch device={device} onChange={setDevice} />
      </div>
      <DeviceFrame device={device}>
        <div className="preview-stage" ref={stage}>
          {[onScreen, next].map((p) =>
            p === null ? null : p === next ? (
              <iframe key={p} ref={nextFrame} data-payload={p} className="preview-frame preview-next" title="Next card preview" aria-hidden tabIndex={-1} src={src} />
            ) : (
              <iframe key={p} data-payload={p} className="preview-frame" title="Live card preview" src={src} />
            ),
          )}
        </div>
      </DeviceFrame>
      {!bare && <p className="note">{canLock ? "Party skips the lock so you can see the card without typing the password." : "Set a password to preview the lock screen."}</p>}
    </section>
  );
}
