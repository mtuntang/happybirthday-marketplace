"use client";
import type { CardSpec } from "@hbm/spec";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

/** What the engine lets a parent page ask for. `previewReward` and `closeDialogs` exist only in a preview iframe (ui.js). */
/** The moment of its loop the reward is on, and the print's shape. */
type RewardView = { at: number | null; shape: string };
type EngineUi = { openCard: () => void; previewReward?: (still?: boolean, view?: RewardView) => void; rewardView?: () => RewardView; closeDialogs?: () => void };
type EngineWindow = Window & { HB?: { game?: unknown; ui?: EngineUi } };
const isBooted = (frame: HTMLIFrameElement | null | undefined) => Boolean((frame?.contentWindow as EngineWindow | null | undefined)?.HB?.game);

/** A screen of the card the page can ask the demo to show. `party` is the game with every dialog closed. */
export type Screen = "wish" | "reward" | "party";
/** `id` counts up, so asking again for the screen already showing is a new request and shows it again. */
export type ScreenRequest = { id: number; screen: Screen };
const NO_REQUEST: ScreenRequest = { id: 0, screen: "party" };

const doc = (frame: HTMLIFrameElement | null | undefined) => frame?.contentDocument ?? null;
/** The screen a card is on, read from its own dialogs, so one opened or closed inside the game counts too. */
const screenOf = (frame: HTMLIFrameElement | null | undefined): Screen => (doc(frame)?.querySelector("#collage[open]") ? "reward" : doc(frame)?.querySelector("#card[open]") ? "wish" : "party");
/** How long the next card may take to load the reward's photos before it is shown anyway. */
const MEDIA_WAIT_MS = 1500;
const mediaReady = (frame: HTMLIFrameElement) =>
  [...(doc(frame)?.querySelectorAll<HTMLImageElement | HTMLVideoElement>("#collage-grid .polaroid:not([data-away]) :is(img, video)") ?? [])].every((m) => ("readyState" in m ? m.readyState >= 2 : m.complete));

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
 * Full screen on a phone: the preview covers the window. It is not the browser's own full screen, which an iPhone gives only
 * to videos, and the iframe stays where it is, so the card keeps playing. Opening adds a history entry, so the phone's back
 * button closes it and does not leave the page.
 */
function useFullScreen() {
  const [full, setFull] = useState(false);
  const section = useRef<HTMLElement>(null);
  const scrolledTo = useRef<number | null>(null);
  const toggle = () => {
    if (full) return history.back(); // `popstate` closes it
    scrolledTo.current = scrollY;
    history.pushState(null, "");
    setFull(true);
  };
  useEffect(() => {
    if (!full) return;
    const onBack = () => setFull(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && history.back();
    window.addEventListener("popstate", onBack);
    window.addEventListener("keydown", onKey);
    // The page behind it takes no focus and is not read out.
    const behind: HTMLElement[] = [];
    for (let el: HTMLElement | null = section.current; el && el !== document.body; el = el.parentElement)
      for (const other of el.parentElement?.children ?? []) if (other !== el && other instanceof HTMLElement && !other.inert) behind.push(other);
    for (const el of behind) el.inert = true;
    return () => {
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("keydown", onKey);
      for (const el of behind) el.inert = false;
    };
  }, [full]);
  // The page is shorter while the preview is out of it, so the browser may have moved it.
  useLayoutEffect(() => {
    if (full || scrolledTo.current === null) return;
    scrollTo({ top: scrolledTo.current, behavior: "instant" });
    scrolledTo.current = null;
  }, [full]);
  return { full, section, toggle };
}

/**
 * The real engine in an iframe. `spec` must already pass parseCardSpec. The engine has no teardown, so a
 * changed spec boots a fresh iframe (`key` is the payload), and the engine's `hb:ready` message is answered
 * with `hb:spec` (see apps/web/public/play/js/boot.js). The card on screen stays put while the next one
 * boots behind it, then the next one dithers in over it, so an edit never blanks the preview.
 */
/**
 * `bare` is the landing page's level window: a Party / Reward switch instead of the lock switch, no note, and the engine
 * skips its title screen (`?attract`). `request` asks the card to show a screen once the right iframe has booted. A changed
 * card opens on the screen the last one was showing.
 */
export function Preview({ spec, mode, onMode, bare = false, request = NO_REQUEST, badge }: { spec: CardSpec; mode: PreviewMode; onMode: (mode: PreviewMode) => void; bare?: boolean; request?: ScreenRequest; badge?: ReactNode }) {
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => {
    if (matchMedia("(max-width: 560px)").matches) setDevice("phone");
  }, []);

  const { full, section, toggle: toggleFull } = useFullScreen();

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
  /** If an iframe of this preview holds focus, return it to `to`. The page does not scroll. */
  const giveFocusBack = (to: Element | null | undefined) => {
    const active = document.activeElement;
    if (active?.tagName === "IFRAME" && stage.current?.contains(active) && to instanceof HTMLElement && to.isConnected) to.focus({ preventScroll: true });
  };

  const [bootedFor, setBootedFor] = useState<string | null>(null);
  const booting = bootedFor !== payload;

  // The screen last asked for, until the card can show it. A new `request.id` replaces it, even for the same screen.
  const [seen, setSeen] = useState(request.id);
  const [pending, setPending] = useState<Screen | null>(null);
  if (seen !== request.id) {
    setSeen(request.id);
    setPending(request.screen);
  }
  const asked = useRef<Screen | null>(null);
  asked.current = pending;
  // An immediate click after typing must wait for the new card, including the dissolve.
  useEffect(() => {
    if (pending === null || booting || next || latest !== settled) return;
    const ui = (stage.current?.querySelector("iframe")?.contentWindow as EngineWindow | null)?.HB?.ui;
    if (!ui) return;
    setPending(null);
    // A dialog takes focus into its iframe. A keyboard visitor stays where they were.
    const before = document.activeElement;
    ui.closeDialogs?.();
    if (pending === "wish") ui.openCard();
    else if (pending === "reward") ui.previewReward?.();
    giveFocusBack(before);
  }, [pending, booting, next, latest, settled]);

  // The Party and Reward buttons. The reward is a screen of the game, so the game itself stays where it was: Party closes it and shows the game again.
  const showScreen = (screen: Screen) => {
    if (shown === "lock") onMode("party");
    setPending(screen);
  };

  // Whether the reward is on screen, read from the engine's own dialog so closing it inside the game keeps the switch right.
  const [rewardShown, setRewardShown] = useState(false);
  useEffect(() => {
    const dialog = (!booting && stage.current?.querySelector("iframe")?.contentDocument?.getElementById("collage")) || null;
    if (!dialog) return;
    const sync = () => setRewardShown(dialog.hasAttribute("open"));
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    return () => watch.disconnect();
  }, [booting, onScreen]);

  useEffect(() => {
    let raf = 0;
    let dissolve: Animation | null = null;
    let carriedAt = 0;
    const tick = () => {
      const frame = next === null ? stage.current?.querySelector("iframe") : nextFrame.current;
      if (!isBooted(frame)) return void (raf = requestAnimationFrame(tick));
      // The landing page's demo stays on its screen: the next card opens the same one while it is still hidden, so a change of
      // scenery repaints the reward in place and the party never flashes by. A request for another screen wins.
      // The builder's preview does the same for the reward only, so an edit to the letter shows in place. The lock screen has no reward to carry to.
      if ((bare || shown === "party") && next !== null && frame && carriedAt === 0) {
        carriedAt = performance.now();
        const now = stage.current?.querySelector("iframe"), screen = screenOf(now), ui = (frame.contentWindow as EngineWindow).HB?.ui;
        if (screen !== "party" && (bare || screen === "reward") && (asked.current === null || asked.current === screen)) {
          const before = document.activeElement;
          if (screen === "wish") ui?.openCard();
          else ui?.previewReward?.(true, (now?.contentWindow as EngineWindow | null)?.HB?.ui?.rewardView?.());
          giveFocusBack(before);
          const from = doc(now)?.querySelector(".print-tray"), to = doc(frame)?.querySelector(".print-tray");
          if (from && to) to.scrollTop = from.scrollTop;
          setPending(null);
        }
      }
      if (carriedAt > 0 && frame && !mediaReady(frame) && performance.now() - carriedAt < MEDIA_WAIT_MS) return void (raf = requestAnimationFrame(tick));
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
  }, [payload, next, bare]);
  useEffect(() => {
    if (!booting) return;
    // The window loses focus when an iframe takes it. `activeElement` is that iframe once it settles.
    const onBlur = () => queueMicrotask(() => giveFocusBack(field.current));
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
    <section className={bare ? "preview level-window" : "preview"} data-device={device} data-full={full ? "" : undefined} ref={section} aria-label="Live preview">
      <div className={bare ? "level-bar" : "preview-bar"}>
        {bare ? (
          <>
            <span>Live demo</span>
            <div className="device-switch" role="group" aria-label="Demo screen">
              <button type="button" className="btn" aria-pressed={!rewardShown} onClick={() => setPending("party")}>
                Party
              </button>
              <button type="button" className="btn" aria-pressed={rewardShown} onClick={() => setPending("reward")}>
                Reward
              </button>
            </div>
          </>
        ) : (
          <div className="preview-modes" role="group" aria-label="Preview screen">
            <button type="button" className="btn" aria-pressed={shown === "party" && !rewardShown} onClick={() => showScreen("party")}>
              Party
            </button>
            <button type="button" className="btn" aria-pressed={shown === "party" && rewardShown} onClick={() => showScreen("reward")}>
              Reward
            </button>
            <button type="button" className="btn" aria-pressed={shown === "lock"} disabled={!canLock} onClick={() => onMode("lock")}>
              Lock screen
            </button>
          </div>
        )}
        <DeviceSwitch device={device} onChange={setDevice} />
      </div>
      <DeviceFrame
        device={device}
        full={full}
        corner={
          <button type="button" className="btn full-btn" aria-label={full ? "Exit full screen" : "Full screen"} onClick={toggleFull}>
            <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" aria-hidden>
              <path fill="currentColor" d={full ? "M2 0h1v3H0V2h2zM6 0h1v2h2v1H6zM0 6h3v3H2V7H0zM6 6h3v1H7v2H6z" : "M0 0h3v1H1v2H0zM6 0h3v3H8V1H6zM0 6h1v2h2v1H0zM8 6h1v3H6V8h2z"} />
            </svg>
            {full && "Exit"}
          </button>
        }
      >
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
      {badge}
      {!bare && <p className="note">{canLock ? "Party skips the lock so you can see the card without typing the password." : "Set a password to preview the lock screen."}</p>}
    </section>
  );
}
