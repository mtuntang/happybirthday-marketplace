// Makes a page reproducible: seeded Math.random + a frozen fake clock.
// The output to compare is the canvas's logical pixels (integer pixel art),
// not a viewport screenshot, so OS text rendering never enters the result.
import type { Page } from "@playwright/test";

export const SEED = 0x5eed;
/** Before the engine's UNLOCK_AT (Oct 12 2026), so the lock shows its countdown. */
export const START = new Date("2026-10-01T12:00:00Z");

export interface Options {
  seed?: number;
  start?: Date;
}

/** mulberry32. Installed before any page script runs. */
function seedMathRandom(seed: number) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * audio.js fills a one-second noise buffer with one `Math.random()` per sample
 * when the first sound plays, so the host's audio rate decides how many numbers
 * it eats: 48000 on Windows, 44100 on the Linux CI runner. Every later random
 * choice (where the pup walks, which wish floats up) then differs per OS. Pin
 * the rate so the stream is the same everywhere.
 */
const AUDIO_SAMPLE_RATE = 48_000;
function pinAudioSampleRate(rate: number) {
  const Real = window.AudioContext;
  if (!Real) return;
  window.AudioContext = class extends Real {
    constructor(options?: AudioContextOptions) {
      super({ ...options, sampleRate: rate });
    }
  };
}

/**
 * Playwright replays `install` then `pauseAt` in every new document, and it
 * advances `performance.now()` by the wall time that passed between the two
 * calls. That offset is random (4-25 ms measured), and it moves rAF frame
 * boundaries relative to timers, so identical runs diverge. Zero it. This must
 * run after the clock's own init scripts, i.e. after `pauseAt`.
 */
function zeroPerformanceOffset() {
  const clock = (globalThis as any).__pwClock?.controller;
  if (!clock) throw new Error("Playwright clock is not installed; cannot zero its tick offset");
  clock.performanceNow(); // replays the install/pauseAt log
  clock._now.ticks = 0;
}

/**
 * Open `url` with a seeded PRNG and a paused clock. Nothing that depends on
 * time (requestAnimationFrame, setTimeout, setInterval, Date, performance)
 * moves until the test calls `advance`.
 */
export async function openDeterministic(page: Page, url: string, { seed = SEED, start = START }: Options = {}) {
  await page.addInitScript(seedMathRandom, seed);
  await page.addInitScript(pinAudioSampleRate, AUDIO_SAMPLE_RATE);
  // The canvas never uses the pixel font, but its arrival resizes the page, and so the canvas, at a random moment.
  await page.route((u) => !["127.0.0.1", "localhost"].includes(u.hostname) || u.pathname.startsWith("/play/fonts/"), (route) => route.abort());
  await page.clock.install({ time: new Date(start.getTime() - 1000) });
  await page.clock.pauseAt(start);
  await page.addInitScript(zeroPerformanceOffset);
  await page.goto(url);
}

/** Advance the fake clock, firing every due frame and timer in order. */
export async function advance(page: Page, ms: number) {
  await page.clock.runFor(ms);
}

export interface CanvasShot {
  width: number;
  height: number;
  png: Buffer;
}

/** The canvas's own pixels as a PNG (`toDataURL`), one logical pixel per pixel. */
export async function readCanvas(page: Page, selector: string): Promise<CanvasShot> {
  const { width, height, url } = await page.locator(selector).evaluate((el) => {
    const c = el as HTMLCanvasElement;
    return { width: c.width, height: c.height, url: c.toDataURL("image/png") };
  });
  return { width, height, png: Buffer.from(url.split(",")[1], "base64") };
}

/** Number of distinct RGBA colours on the canvas; 1 means it is blank. */
export function distinctColors(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const px = new Uint32Array(c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.buffer);
    return new Set(px).size;
  });
}
