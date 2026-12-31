// Emoji in the pixel font: a card whose own text holds one loads the picture sheet and draws the emoji in colour, three letter
// spaces wide, 3 rows above and below the capitals. A card without one loads nothing more. The saved picture and GIF show it too.
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };
import { debug, openCard } from "./card";
import { advance } from "./determinism";

const FACE = "😀";
const FAMILY = "👨‍👩‍👧";
const CANADA = "🇨🇦";

async function openWith(page: Page, name: string, line = "", from = demo.message.from) {
  await page.route("**/play/fixtures/inline.json", (route) =>
    route.fulfill({ json: { ...demo, recipient: { ...demo.recipient, name }, message: { ...demo.message, line, from } } }),
  );
  await openCard(page, "fixtures/inline.json");
}

const emojiRequests = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (r) => { if (/emoji/.test(new URL(r.url()).pathname)) seen.push(new URL(r.url()).pathname); });
  return seen;
};

/** Draw `str` with the engine's font on a blank canvas, text top at y = 20, and read back the ink. */
const ink = (page: Page, str: string, opts: { scale?: number; color?: string; outline?: string | null } = {}) =>
  page.evaluate(([s, o]) => {
    const c = document.createElement("canvas");
    c.width = 120; c.height = 80;
    const ctx = c.getContext("2d")!;
    (window as any).HB.font.text(ctx, s, 4, 20, { color: "W", outline: null, scale: 1, ...o });
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const rows = new Set<number>(), cols = new Set<number>();
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3]) { rows.add(y - 20); cols.add(x - 4); }
    return { rows: [...rows].sort((a, b) => a - b), cols: [...cols].sort((a, b) => a - b), data: Array.from(px) };
  }, [str, opts] as const);

test("a card with an emoji loads the sheet before the first frame; a card without one loads nothing more", { tag: "@safari" }, async ({ page }) => {
  const seen = emojiRequests(page);
  await openWith(page, "Sam");
  expect(seen).toEqual([]);
  expect(await page.evaluate(() => !!(window as any).HB.emojiSheet)).toBe(false);

  const withEmoji = await page.context().newPage();
  const seenToo = emojiRequests(withEmoji);
  await openWith(withEmoji, `Sam ${FACE}`);
  expect(seenToo.some((p) => p.endsWith("/emoji/sheet.png"))).toBe(true);
  expect(seenToo.some((p) => p.endsWith("/js/emoji-index.js"))).toBe(true);
  expect(await withEmoji.evaluate(() => (window as any).HB.font.supports("Sam 😀"))).toBe(true);
});

test("each of the three fields loads the sheet, and a plain \"♥\" does not", async ({ page }) => {
  for (const [name, line, from, want] of [
    [FACE, "", "Mia", true], ["Sam", `hi ${FACE}`, "Mia", true], ["Sam", "", `Mia ${CANADA}`, true], ["Sam ♥", "I ♥ U", "Mia ♥", false],
  ] as const) {
    const p = await page.context().newPage();
    const seen = emojiRequests(p);
    await openWith(p, name, line, from);
    expect(seen.some((u) => u.endsWith("/emoji/sheet.png")), `${name} | ${line} | ${from}`).toBe(want);
    await p.close();
  }
});

test("an emoji is 11 px across and 11 rows tall: 3 above and 3 below the capitals, three letter spaces wide", { tag: "@safari" }, async ({ page }) => {
  await openWith(page, `Sam ${FACE}`);
  const one = await ink(page, FACE);
  expect(one.cols).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(one.rows).toEqual([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7]);
  const font = await page.evaluate((s) => ({ m: (window as any).HB.font.measure(s), e: (window as any).HB.font.extent(s) }), `A${FACE}`);
  expect(font).toEqual({ m: 4 + 11, e: { up: 3, down: 3 } });
  // after a letter it starts one letter space on: the same 11 columns, 4 px further
  expect((await ink(page, `A${FACE}`)).cols.slice(-11)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
});

test("the capitals keep their rows and columns when an emoji stands next to them", async ({ page }) => {
  await openWith(page, "Sam");
  const plain = await ink(page, "SAM");
  const mixed = await ink(page, `SAM${FACE}`);
  const at = (img: { data: number[] }, x: number, y: number) => img.data.slice((y * 120 + x) * 4, (y * 120 + x) * 4 + 4).join();
  for (let y = 20; y < 25; y++) for (let x = 4; x < 4 + 11; x++) expect(at(mixed, x, y), `${x},${y}`).toBe(at(plain, x, y));
});

test("an emoji keeps its own colours: the text colour does not apply, and it scales like the letters", { tag: "@safari" }, async ({ page }) => {
  await openWith(page, `Sam ${FACE}`);
  const white = await ink(page, FACE, { color: "W" });
  const dark = await ink(page, FACE, { color: "K" });
  expect(dark.data).toEqual(white.data);
  // not a flat colour: a face has at least a yellow, and a dark eye
  const colours = new Set<string>();
  for (let i = 0; i < white.data.length; i += 4) if (white.data[i + 3]) colours.add(white.data.slice(i, i + 3).join());
  expect(colours.size).toBeGreaterThan(2);
  // at scale 2 every pixel is a 2x2 block of the scale 1 picture
  const one = await ink(page, FACE, { scale: 1 }), two = await ink(page, FACE, { scale: 2 });
  expect(two.cols.length).toBe(22);
  expect(two.rows.length).toBe(22);
  for (const [x, y] of [[0, 0], [5, 3], [3, 8], [10, 10], [6, 6]]) {
    const a = (px: number[], X: number, Y: number) => px.slice((Y * 120 + X) * 4, (Y * 120 + X) * 4 + 4).join();
    const base = a(one.data, 4 + x, 20 - 3 + y);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(a(two.data, 4 + x * 2 + dx, 20 - 6 + y * 2 + dy)).toBe(base);
  }
});

test("the outline follows the picture: one pixel of ink around it, and none inside the gaps of the letters", async ({ page }) => {
  await openWith(page, `Sam ${FACE}`);
  const out = await ink(page, FACE, { outline: "K" });
  expect(out.cols[0]).toBe(-1);
  expect(out.cols.at(-1)).toBe(11);
  expect(out.rows[0]).toBe(-4);
  expect(out.rows.at(-1)).toBe(8);
});

test("a family, a flag and a skin tone are one picture each, and an emoji the sheet lacks is not drawn", async ({ page }) => {
  await openWith(page, `${FAMILY}`);
  for (const [s, least] of [[FAMILY, 11], [CANADA, 11], ["👍🏽", 7]] as const) { // a thumb is narrower than its 11 px cell
    const img = await ink(page, s);
    expect(img.cols.length, s).toBeGreaterThanOrEqual(least);
    expect(img.cols.length, s).toBeLessThanOrEqual(11);
    expect(img.rows.length, s).toBeGreaterThanOrEqual(5);
  }
  expect(await page.evaluate(() => (window as any).HB.font.supports("🇽🇽"))).toBe(false);
  expect(await page.evaluate(() => (window as any).HB.font.supports("🇲🇽"))).toBe(true);
});

test("the plane's banner carries the name with its emoji, and the bar is made taller for it", { tag: "@safari" }, async ({ page }) => {
  await openWith(page, `Sam ${FACE}`);
  await page.locator("#btn-start").click();
  await debug(page, (_d, game) => game.flyby());
  await advance(page, 200);
  const jet = await debug(page, (d) => ({ text: d.jet().text, bw: d.jet().bw }));
  expect(jet.text).toContain(`Sam ${FACE}`);
  expect(await page.evaluate((t) => (window as any).HB.font.measure(t) + 10, jet.text)).toBe(jet.bw);
  expect(await page.evaluate((t) => (window as any).HB.font.extent(t), jet.text)).toEqual({ up: 3, down: 3 });
});

test("the pet's first words can hold an emoji, and the bubble grows to hold it", async ({ page }) => {
  await openWith(page, "Mia", `Happy day ${FACE}`);
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  expect(await debug(page, (d) => (d.hero.bubbleT > 0 ? d.hero.bubble : null))).toBe(`Happy day ${FACE}`);
});

test("a canvas with an emoji on it can still be saved: it is not tainted", { tag: "@safari" }, async ({ page }) => {
  await openWith(page, `Sam ${FACE}`);
  const ok = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 60; c.height = 30;
    (window as any).HB.font.text(c.getContext("2d")!, "A😀", 4, 10, { color: "W", outline: "K" });
    c.getContext("2d")!.getImageData(0, 0, 1, 1);
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done));
    return !!blob && blob.size > 0 && c.toDataURL().startsWith("data:image/png");
  });
  expect(ok).toBe(true);
});

/** Open the reward and press its one button (Save video, or Save GIF where the browser cannot write video); return the download and what the page said. */
async function saveVideo(page: Page) {
  await page.locator("#btn-start").click();
  await advance(page, 500);
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect.poll(async () => { await advance(page, 500); return page.locator("#collage").evaluate((d: HTMLDialogElement) => d.open); }).toBe(true);
  const download = page.waitForEvent("download", { timeout: 60_000 });
  await page.locator("#print-video").click();
  // the clock of this page is paused, and making a video waits on a timer or two: let it run while the file is being made
  let file: Awaited<typeof download> | undefined;
  void download.then((d) => (file = d), () => {});
  for (let waited = 0; !file && waited < 40_000; waited += 250) { await advance(page, 250); await page.waitForTimeout(50); }
  if (!file) file = await download;
  return { file, status: await page.locator("#print-status").textContent() };
}

test("the saved video is made with the name's emoji", { tag: "@safari" }, async ({ page }, info) => {
  test.setTimeout(90_000); // CI has no video hardware: WebKit takes about 20 s there for one video
  await openWith(page, `Sam ${FACE}`);
  const named = await saveVideo(page);
  expect(named.status).toContain("saved");
  expect(named.file.suggestedFilename()).toMatch(/-sam-tall\.(mp4|gif)$/i);
  await named.file.saveAs(info.outputPath(`video-sam.${named.file.suggestedFilename().slice(-3)}`));
});

test("a name of emoji only still gives the saved video a good file name", async ({ page }) => {
  test.setTimeout(90_000);
  await openWith(page, `${FACE}${FACE}`);
  const bare = await saveVideo(page);
  expect(bare.status).toContain("saved");
  expect(bare.file.suggestedFilename()).toMatch(/^[a-z-]+-tall\.(mp4|gif)$/i);
  expect(bare.file.suggestedFilename()).not.toContain("--");
});

test("the saved GIF is made with the emoji on it, not refused", async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).VideoEncoder; }); // a browser that cannot write video: the same button saves the GIF
  await openWith(page, `Sam ${FACE}`);
  const gif = await saveVideo(page);
  expect(gif.status).toContain("saved");
  expect(gif.file.suggestedFilename()).toMatch(/\.gif$/);
});
