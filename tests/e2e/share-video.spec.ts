// The reward saves as ONE video, tall or wide (play/js/print.js `video`, video.js, ui.js). The shape buttons, the button's words and
// the files it makes. A real H.264 encoder is needed for the video itself: Playwright's own Chromium may lack it, so those tests skip
// when the browser cannot write H.264 (run them with PW_CHANNEL=chrome for the installed Chrome), and the GIF path is tested with the
// encoder taken away.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { hashAnswer } from "../../packages/spec/src/hash";
import { engineReady } from "./card";

test.use({ channel: process.env.PW_CHANNEL });

const SAMPLES = ["beach", "cake", "cookies", "dog", "hike", "karaoke", "noodles", "roadtrip", "selfie", "watermelon"];
const photo = (name: string) => ({ src: `/sample/${name}.webp`, alt: name });
const REWARDS = {
  three: { kind: "collage", items: SAMPLES.slice(0, 3).map(photo) },
  eleven: { kind: "collage", items: [...SAMPLES.map(photo), { src: "/sample/candles.mp4", alt: "candles" }] },
  letter: { kind: "letter", paragraphs: ["Happy birthday Mia! I made this with all my love.", "You did every goal, and now this is yours to keep."], sign: "with love, Sam" },
};
type Kind = keyof typeof REWARDS;

const card = (reward: unknown, name: string) => ({
  v: 1, occasion: "birthday", scenery: "meadow", character: "pup", recipient: { name, age: 7 }, message: { body: "", from: "Sam" },
  lock: { opensOn: "2026-12-25", password: { ...hashAnswer("SNOWBALL", "exact"), hint: "WHAT YOU ROLL" } },
  reward,
});

/** The reward of a card that exists only in this test, open on screen. */
async function openReward(page: Page, kind: Kind = "three", name = "Mia") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: card(REWARDS[kind], name) }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await engineReady(page);
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.locator("#collage")).toHaveAttribute("open", "");
  await expect(page.locator("#print-video")).toBeEnabled(); // it waits for the question "can this browser write video?"
  return errors;
}
const canWriteVideo = (page: Page) => page.evaluate(() => (window as any).HB.canMakeVideo() as Promise<boolean>);
const stageWidth = (page: Page) => page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
/** The encoders started so far: a video that is kept, or shared again, must not be made twice. */
const countEncoders = (page: Page) => page.addInitScript(() => {
  (window as any).__encoders = 0;
  const Real = (window as any).VideoEncoder;
  if (!Real) return;
  (window as any).VideoEncoder = class extends Real { constructor(init: unknown) { super(init); (window as any).__encoders++; } };
  (window as any).VideoEncoder.isConfigSupported = Real.isConfigSupported.bind(Real);
});
const encoders = (page: Page) => page.evaluate(() => (window as any).__encoders as number);

/** What an MP4's boxes say: the checks Instagram's list asks for, read without ffmpeg. */
function readMp4(file: Buffer) {
  const top: string[] = [], all: string[] = [];
  const found: { width: number; height: number; timescale: number; duration: number; samples: number; handlers: string[] } = { width: 0, height: 0, timescale: 0, duration: 0, samples: 0, handlers: [] };
  const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "udta", "dinf", "meta"]);
  const walk = (from: number, to: number, depth: number) => {
    for (let i = from; i + 8 <= to; ) {
      let size = file.readUInt32BE(i);
      const kind = file.toString("latin1", i + 4, i + 8);
      if (size === 1) size = Number(file.readBigUInt64BE(i + 8));
      if (size === 0) size = to - i;
      (depth ? all : top).push(kind), all.push(kind);
      const body = i + 8;
      if (kind === "mvhd") { found.timescale = file.readUInt32BE(body + 12); found.duration = file.readUInt32BE(body + 16); }
      if (kind === "tkhd") { found.width = file.readUInt32BE(body + 76) / 65536; found.height = file.readUInt32BE(body + 80) / 65536; }
      if (kind === "hdlr") found.handlers.push(file.toString("latin1", body + 8, body + 12));
      if (kind === "stsz") found.samples = file.readUInt32BE(body + 8);
      if (CONTAINERS.has(kind)) walk(body + (kind === "meta" ? 4 : 0), i + size, depth + 1);
      i += size;
    }
  };
  walk(0, file.length, 0);
  return { top, all, ...found, seconds: found.duration / found.timescale, fps: found.samples / (found.duration / found.timescale) };
}

test("the reward opens on Tall on every screen, and each shape button has a word", async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    await openReward(page);
    const tall = page.getByRole("button", { name: "Tall" }), wide = page.getByRole("button", { name: "Wide" });
    await expect(tall).toHaveAttribute("aria-pressed", "true");
    await expect(wide).toHaveAttribute("aria-pressed", "false");
    expect(await stageWidth(page)).toBeLessThan(200); // the print on screen is the tall one
    await expect(tall.locator("i")).toBeVisible(); // a small picture of the shape, beside the word
    await expect(page.locator("#print-video")).toHaveText(/^Save (video|GIF)$/); // one button, where there were two
    await expect(page.getByRole("button", { name: "Save print" })).toHaveCount(0);
    await page.reload();
  }
});

test("Wide changes the print on screen at once, and the next reward opens on Tall again", async ({ page }) => {
  await openReward(page);
  await page.getByRole("button", { name: "Wide" }).click();
  expect(await stageWidth(page)).toBeGreaterThan(200); // no waiting: the click handled it
  await expect(page.getByRole("button", { name: "Wide" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Tall" })).toHaveAttribute("aria-pressed", "false");
  await page.locator("#collage [data-close]").first().click();
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.getByRole("button", { name: "Tall" })).toHaveAttribute("aria-pressed", "true");
  expect(await stageWidth(page)).toBeLessThan(200);
});

const SIZES = [[390, 844], [390, 664], [360, 640], [844, 390], [1280, 800]] as const;
const MATRIX = [
  ...SIZES.map(([w, h]) => ["three", w, h] as const),
  ...(["eleven", "letter"] as const).flatMap((kind) => ([[390, 664], [844, 390], [1280, 800]] as const).map(([w, h]) => [kind, w, h] as const)),
];
for (const [kind, width, height] of MATRIX)
  test(`the whole print and every button are on screen, before, while the video is made and after, in both shapes: ${kind} at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    let held = false, gate: Promise<void> = Promise.resolve(), release = () => {};
    await page.route("**/sample/*", async (route) => { if (held) await gate; await route.continue(); }); // holds the photos back: the video stays "being made"
    await openReward(page, kind);
    const ok = async (when: string, shape: string) => {
      const r = await page.evaluate(() => {
        const rect = (sel: string) => { const b = document.querySelector(sel)!.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
        const tray = document.querySelector(".print-tray") as HTMLElement;
        const buttons = ["[data-shape=portrait]", "[data-shape=landscape]", "#print-video", "#collage [data-close]"].map(rect);
        return { print: rect("#print"), buttons, scrolls: tray.scrollHeight > tray.clientHeight + 1, w: innerWidth, h: innerHeight, letter: !!document.querySelector("#reward-letter:not([hidden])") };
      });
      const label = `${when}, ${shape}`;
      for (const b of r.buttons) {
        expect(b.top, `${label}: a button is above the screen`).toBeGreaterThanOrEqual(-0.5);
        expect(b.bottom, `${label}: a button is below the screen`).toBeLessThanOrEqual(r.h + 0.5);
      }
      expect(r.print.left, `${label}: print`).toBeGreaterThanOrEqual(-0.5);
      expect(r.print.right, `${label}: print`).toBeLessThanOrEqual(r.w + 0.5);
      if (!r.letter) { // only a long letter may scroll
        expect(r.print.top, `${label}: print is cut off at the top`).toBeGreaterThanOrEqual(-0.5);
        expect(r.print.bottom, `${label}: print is cut off at the bottom`).toBeLessThanOrEqual(r.h + 0.5);
        expect(r.scrolls, `${label}: the print scrolls`).toBe(false);
      }
    };
    for (const shape of ["Tall", "Wide"]) {
      await page.getByRole("button", { name: shape }).click();
      await ok("before", shape);
      held = true;
      gate = new Promise<void>((done) => (release = done));
      await page.locator("#print-video").click();
      await expect(page.locator("#print-video")).toHaveText(/^Making \d+%$/);
      await expect(page.locator("#print-video")).toBeDisabled();
      await ok("while", shape);
      held = false;
      release();
      await expect(page.locator("#print-video")).not.toHaveText(/^Making/, { timeout: 120_000 });
      await ok("after", shape);
    }
  });

test("a browser that cannot write video gets the GIF from the same button, and says so before the first tap", async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).VideoEncoder; });
  await openReward(page);
  await expect(page.locator("#print-video")).toHaveText("Save GIF");
  const download = page.waitForEvent("download");
  await page.locator("#print-video").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("happy-birthday-Mia-tall.gif");
  expect(readFileSync((await file.path())!).toString("latin1", 0, 6)).toBe("GIF89a");
  await page.getByRole("button", { name: "Wide" }).click();
  await expect(page.locator("#print-video")).toHaveText("Save GIF"); // the other shape has no file yet
  const wide = page.waitForEvent("download");
  await page.locator("#print-video").click();
  expect((await wide).suggestedFilename()).toBe("happy-birthday-Mia-wide.gif");
});

test("a name of emoji only leaves no dash and no gap in the file name", async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).VideoEncoder; }); // the quick path: the name is the same
  await openReward(page, "three", "🎂");
  const download = page.waitForEvent("download");
  await page.locator("#print-video").click();
  expect((await download).suggestedFilename()).toBe("happy-birthday-tall.gif");
});

test("a film drawn in parts is the film drawn at once, whatever the live party does between the parts", async ({ page }) => {
  await openReward(page);
  const r = await page.evaluate(() => {
    const HB = (window as any).HB, dbg = HB.game.debug, n = 120, step = 1 / 30;
    const base = HB.game.filmBase();
    const whole: HTMLCanvasElement[] = HB.game.film(n, 10, n, step, 0, base);
    const parts: HTMLCanvasElement[] = [];
    for (let v = 0; v < n; v += 30) {
      if (v) { // the live party goes on: its clock, its balloons rising, one leaving and a new one coming
        dbg.state.t += 0.4;
        dbg.balloons.splice(0, 1);
        for (const b of dbg.balloons) { b.x += 7; b.y -= 30; b.ph += 1; }
        dbg.balloons.push({ x: 20, y: 90, vy: -9, ph: 3, gold: false, sw: { a: "R", b: "R", c: "R" }, ambient: true });
      }
      parts.push(...HB.game.film(n, 10, 30, step, v, base));
    }
    const px = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    const same = whole.every((c, i) => { const a = px(c), b = px(parts[i]!); return a.every((v, k) => v === b[k]); });
    return { frames: parts.length, same };
  });
  expect(r).toEqual({ frames: 120, same: true });
});

for (const scenery of ["meadow", "beach-sunset", "city-rooftop", "moon", "snowy-night"])
  test(`beside the print, the video shows the scenery and nothing of the party: ${scenery}`, async ({ page }) => {
    await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...card(REWARDS.three, "Mia"), scenery } }));
    await page.goto("/play/?spec=fixtures/inline.json");
    await page.waitForFunction(() => Boolean((window as any).HB?.game));
    const seen = await page.evaluate(() => {
      const { game } = (window as any).HB;
      const read = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      const bare = read(game.bareScene()), party = read(game.film(20, 0, 1)[0]);
      game.blowAll();
      const later = read(game.bareScene());
      let holes = 0, moved = 0, hidden = 0;
      for (let i = 0; i < bare.length; i += 4) {
        if (bare[i + 3] !== 255) holes++;
        if (bare[i] !== later[i] || bare[i + 1] !== later[i + 1] || bare[i + 2] !== later[i + 2]) moved++;
        if (bare[i] !== party[i] || bare[i + 1] !== party[i + 1] || bare[i + 2] !== party[i + 2]) hidden++;
      }
      return { holes, moved, hidden };
    });
    expect(seen.holes, "the scenery covers the whole picture").toBe(0);
    expect(seen.moved, "it does not change with the party").toBe(0);
    expect(seen.hidden, "the cake, the pet and the presents are left out").toBeGreaterThan(800);
  });

test.describe("with a browser that writes H.264", () => {
  test.beforeEach(async ({ page }) => {
    await countEncoders(page);
  });

  for (const [shape, name, width, height] of [["Tall", "tall", 1080, 1920], ["Wide", "wide", 1920, 1080]] as const)
    for (const kind of ["three", "eleven", "letter"] as const)
      test(`Save video makes one MP4 file: ${kind}, ${name}`, async ({ page }) => {
        test.setTimeout(180_000);
        await openReward(page, kind);
        test.skip(!(await canWriteVideo(page)), "this browser cannot write H.264");
        await expect(page.locator("#print-video")).toHaveText("Save video");
        await page.getByRole("button", { name: shape }).click();
        const download = page.waitForEvent("download", { timeout: 150_000 });
        await page.locator("#print-video").click();
        const file = await download;
        expect(file.suggestedFilename()).toBe(`happy-birthday-Mia-${name}.mp4`);
        const bytes = readFileSync((await file.path())!);
        const mp4 = readMp4(bytes);
        expect(mp4.top.indexOf("moov"), "the index comes before the pictures").toBeGreaterThan(-1);
        expect(mp4.top.indexOf("moov")).toBeLessThan(mp4.top.indexOf("mdat"));
        expect(mp4.handlers, "one track, and it is video").toEqual(["vide"]);
        expect(mp4.all.filter((k) => ["edts", "elst", "udta", "meta", "ilst"].includes(k)), "no edit list and no tags").toEqual([]);
        expect([mp4.width, mp4.height]).toEqual([width, height]);
        expect(mp4.fps).toBeCloseTo(30, 1);
        expect(mp4.seconds).toBeGreaterThanOrEqual(3);
        expect(mp4.seconds).toBeLessThanOrEqual(60);
        expect(bytes.length).toBeLessThan(15_000_000);
        expect(bytes.includes(Buffer.from("avc1")), "H.264").toBe(true);
        expect(bytes.includes(Buffer.from("Mediabunny")), "the name of our tool is not written into the file").toBe(false);
        // whole rounds of the loop: 10 frames of the loop are 30 frames of the video
        expect(mp4.samples % 3).toBe(0);
      });

  test("a video that is kept is not made again: going back to a shape saves its file, a new shape starts again", async ({ page }) => {
    test.setTimeout(120_000);
    await openReward(page);
    test.skip(!(await canWriteVideo(page)), "this browser cannot write H.264");
    const first = page.waitForEvent("download");
    await page.locator("#print-video").click();
    await first;
    const made = await encoders(page);
    expect(made).toBeGreaterThan(0);
    const again = page.waitForEvent("download");
    await page.locator("#print-video").click();
    expect((await again).suggestedFilename()).toBe("happy-birthday-Mia-tall.mp4");
    expect(await encoders(page), "the same video, not a new one").toBe(made);
    await page.getByRole("button", { name: "Wide" }).click();
    await expect(page.locator("#print-video")).toHaveText("Save video"); // the other shape has no video yet
    const wide = page.waitForEvent("download");
    await page.locator("#print-video").click();
    expect((await wide).suggestedFilename()).toBe("happy-birthday-Mia-wide.mp4");
    await page.getByRole("button", { name: "Tall" }).click();
    const back = page.waitForEvent("download");
    const before = await encoders(page);
    await page.locator("#print-video").click();
    expect((await back).suggestedFilename()).toBe("happy-birthday-Mia-tall.mp4");
    expect(await encoders(page)).toBe(before);
  });
});

test.describe("on a phone that can share files", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const stubShare = (page: Page, how: "ok" | "closed" | "none") =>
    page.addInitScript((how) => {
      const calls: unknown[] = [];
      (window as any).__shares = calls;
      if (how === "none") { (navigator as any).canShare = undefined; (navigator as any).share = undefined; return; }
      (navigator as any).canShare = (data: any) => !!(data && data.files && data.files.length);
      (navigator as any).share = async (data: any) => {
        calls.push({ files: data.files.map((f: File) => ({ name: f.name, type: f.type, size: f.size })), tap: navigator.userActivation.isActive });
        if (how === "closed") throw new DOMException("Share canceled", "AbortError");
      };
    }, how);
  const shares = (page: Page) => page.evaluate(() => (window as any).__shares as { files: { name: string; type: string; size: number }[]; tap: boolean }[]);

  test.beforeEach(async ({ page }) => {
    await countEncoders(page);
  });

  test("the video is made on the first tap, shared only on a second one, once per tap; a closed menu is no error and opens again without a new video", async ({ page }) => {
    test.setTimeout(150_000);
    await stubShare(page, "closed");
    await openReward(page);
    test.skip(!(await canWriteVideo(page)), "this browser cannot write H.264");
    await page.locator("#print-video").click();
    await expect(page.locator("#print-video")).toHaveText("Share video", { timeout: 120_000 });
    expect(await shares(page), "nothing is shared by itself").toEqual([]);
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
    const made = await encoders(page);
    await page.locator("#print-video").click();
    await expect.poll(async () => (await shares(page)).length).toBe(1);
    const [call] = await shares(page);
    expect(call!.files).toHaveLength(1);
    expect(call!.files[0]).toMatchObject({ name: "happy-birthday-Mia-tall.mp4", type: "video/mp4" });
    expect(call!.files[0]!.size).toBeGreaterThan(10_000);
    expect(call!.tap, "the share starts from a tap").toBe(true);
    await expect(page.locator("#print-video")).toHaveText("Share video");
    await expect(page.locator("#print-video")).toBeEnabled();
    await expect(page.locator("#print-status")).not.toContainText("did not work"); // the person closed the menu: not an error
    await page.locator("#print-video").click();
    await expect.poll(async () => (await shares(page)).length).toBe(2);
    expect(await encoders(page), "the same video, not a new one").toBe(made);
    // the quiet Save downloads the same file
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("happy-birthday-Mia-tall.mp4");
    // another shape: back to Save video
    await page.getByRole("button", { name: "Wide" }).click();
    await expect(page.locator("#print-video")).toHaveText("Save video");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeHidden();
    await expect(page.locator("#print-status")).toBeHidden(); // "your video is ready" was about the tall one
  });

  test("a phone that cannot share files downloads the video by itself when it is ready", async ({ page }) => {
    test.setTimeout(150_000);
    await stubShare(page, "none");
    await openReward(page);
    test.skip(!(await canWriteVideo(page)), "this browser cannot write H.264");
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.locator("#print-video").click();
    expect((await download).suggestedFilename()).toBe("happy-birthday-Mia-tall.mp4");
    await expect(page.locator("#print-video")).toHaveText("Save video");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeHidden();
  });
});
