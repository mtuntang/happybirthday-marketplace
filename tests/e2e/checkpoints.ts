// The parity checkpoints, shared by the recorder (scripts/record-goldens.ts,
// which points it at the original repos) and parity.spec.ts (which points it at
// the new engine). One code path means both sides get identical inputs.
import { PNG } from "pngjs";
import type { Browser } from "@playwright/test";
import { advance, openDeterministic, readCanvas, type CanvasShot } from "./determinism";
import { engineReady } from "./card";
import { unlock } from "./unlock";

export interface Variant {
  name: string;
  /** Spec fixture the new engine loads. The originals have it baked in. */
  spec: string;
  password: string;
}
export const VARIANTS: Variant[] = [
  { name: "site", spec: "fixtures/site.json", password: "COCONUT" },
  { name: "shim", spec: "fixtures/shim.json", password: "WARCRIME" },
];

export const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  portrait: { width: 390, height: 844 }, // the party canvas grows taller here
} as const;
export type ViewportName = keyof typeof VIEWPORTS;

/**
 * lock: the lock before the date. party: ~4 s after unlocking. lock-after-date:
 * the lock once the date has passed. flyby: the welcome F-14 after the goals
 * popup closes, the first moment the recipient's name is drawn on the canvas.
 */
export const STEPS = ["lock", "party", "lock-after-date", "flyby"] as const;
export type Step = (typeof STEPS)[number];

/** Before both unlock dates (Oct 12 and Oct 16 2026): the lock shows its countdown. */
const BEFORE = new Date("2026-10-01T12:00:00Z");
/** After both: the lock says "use the key". */
const AFTER = new Date("2026-10-20T12:00:00Z");
const PARTY_SECONDS = 4;

/** Under the Playwright test dir; matches `snapshotPathTemplate` in playwright.config.ts. */
export const GOLDEN_SUBDIR = "__screenshots__/parity.spec.ts";
export const goldenName = (v: Variant, vp: ViewportName, step: Step) => `${v.name}-${vp}-${step}.png`;

/**
 * party.js sizes the canvas from the height of `.stage-frame`, which is what is
 * left of the window after the header, toolbar and hint. Their heights depend
 * on the host's fallback fonts (the page asks Google for a pixel font the tests
 * block), so the same page makes a taller canvas on one OS than another. Pin the
 * frame so the canvas size depends on the viewport alone.
 */
function pinStageFrame() {
  const add = () => {
    const style = document.createElement("style");
    style.textContent = ".stage-frame { flex: none !important; height: 60vh !important; }";
    document.head.append(style);
  };
  // This runs before the document has a <head>; add the rule the moment it does.
  if (document.head) return add();
  new MutationObserver((_, observer) => {
    if (!document.head) return;
    observer.disconnect();
    add();
  }).observe(document, { childList: true, subtree: true });
}

/**
 * Open `url` in a fresh context, drive it to `step`, and read the canvas.
 * `url` is the new engine with `?spec=` or an original repo's index. `spec`
 * serves a card that has no fixture file at `play/fixtures/inline.json`.
 */
export async function capture(
  browser: Browser,
  { url, variant, viewport, step, spec }: { url: string; variant: Variant; viewport: ViewportName; step: Step; spec?: unknown },
): Promise<CanvasShot> {
  const context = await browser.newContext({
    viewport: VIEWPORTS[viewport],
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-US",
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(pinStageFrame);
    // a spec that exists only for this capture: `url` then points at `fixtures/inline.json`
    if (spec) await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: spec }));
    await openDeterministic(page, url, { start: step === "lock-after-date" ? AFTER : BEFORE });
    await engineReady(page); // the new engine boots after fetching its spec; the originals are ready at once
    if (step === "party") {
      await unlock(page, variant.password);
      await advance(page, PARTY_SECONDS * 1000);
      return await readCanvas(page, "#stage");
    }
    if (step === "flyby") {
      await unlock(page, variant.password);
      await advance(page, 3100); // the goals popup opens 3 s after the party starts
      await page.locator("#goals [data-close]").click(); // closing it schedules the welcome flyby 1.5 s out
      await advance(page, 4000);
      return await readCanvas(page, "#stage");
    }
    await advance(page, 3000);
    return await readCanvas(page, "#lock-canvas");
  } finally {
    await context.close();
  }
}

/** Number of RGBA pixels that differ; a size mismatch counts as every pixel. */
export function diffPixels(a: Buffer, b: Buffer): number {
  const x = PNG.sync.read(a), y = PNG.sync.read(b);
  if (x.width !== y.width || x.height !== y.height) return Math.max(x.width * x.height, y.width * y.height);
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    if (x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1] || x.data[i + 2] !== y.data[i + 2] || x.data[i + 3] !== y.data[i + 3]) n++;
  }
  return n;
}
