// "Save print" keeps every page of the reward, not only the one on show. More than four photos are several pages (four frames
// that take turns), and the saved PNG holds all of them, the first on top. One page saves the file it always did.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const CARD = "e73dd888-75f6-4908-924e-168d9bd420ba";
const IPHONE_CANVAS = 16_777_216; // px, the most Safari on an iPhone draws on one canvas

/** Photo `n` is a flat colour, so a pixel of the saved file says which photo it shows. */
const colourOf = (n: number): [number, number, number] => [(n * 67 + 30) % 256, (n * 131 + 90) % 256, (n * 29 + 150) % 256];
const svgOf = (n: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="rgb(${colourOf(n).join(",")})"/></svg>`;

/** The photos in the four frames on page `p` (counting from 0): frame f holds photos f, f + 4, f + 8, and a short last page keeps the older one. */
const onPage = (count: number, p: number) => [0, 1, 2, 3].map((f) => f + 4 * Math.min(p, Math.ceil((count - f) / 4) - 1));

async function openReward(page: Page, count: number) {
  const items = Array.from({ length: count }, (_, i) => ({ src: `/assets/cards/${CARD}/photo-${i}.svg`, alt: `Photo ${i + 1} for Sam` }));
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...demo, message: { body: "", from: "Mia" }, reward: { kind: "collage", items } } }));
  await page.route("**/assets/cards/**", (route) => route.fulfill({ body: svgOf(Number(/photo-(\d+)/.exec(route.request().url())![1])), contentType: "image/svg+xml" }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.locator("#collage")).toBeVisible();
  await expect(page.locator("#collage-grid img").first()).toHaveJSProperty("complete", true);
}

/** The middle of each of the four frames, as a share of the print's width and height. */
const frameCentres = (page: Page) =>
  page.evaluate(() => {
    const a = document.getElementById("print")!.getBoundingClientRect();
    const frames = [...document.querySelectorAll("#collage-grid .print-stack, #collage-grid > .polaroid")];
    return frames.map((f) => {
      const b = f.querySelector("img")!.getBoundingClientRect();
      return { x: (b.left + b.width / 2 - a.left) / a.width, y: (b.top + b.height / 2 - a.top) / a.height };
    });
  });

type Saved = { width: number; height: number; pages: number; pixels: number[][][] };

/** Press Save print, and read the PNG it gives: its size and the colour at the middle of each frame of each page. */
async function savePrint(page: Page): Promise<Saved> {
  const centres = await frameCentres(page);
  const world = await page.evaluate(() => {
    const back = document.querySelector<HTMLCanvasElement>(".print-back")!;
    const w = (document.getElementById("stage") as HTMLCanvasElement).width;
    return { w, h: back.height / (back.width / w) };
  });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save print" }).click()]);
  const png = readFileSync((await download.path())!).toString("base64");
  return page.evaluate(async ({ png, centres, world }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    const s = c.width / (world.w + 6), sheet = (world.h + 6) * s, pages = Math.round(c.height / sheet);
    const pixels = Array.from({ length: pages }, (_, p) => centres.map((m) => [...x.getImageData(Math.round(s * (3 + m.x * world.w)), Math.round(p * sheet + s * (3 + m.y * world.h)), 1, 1).data.slice(0, 3)]));
    return { width: c.width, height: c.height, pages, pixels };
  }, { png, centres, world });
}

const near = (got: number[], want: number[]) => got.every((v, i) => Math.abs(v - want[i]) <= 3);
const shows = (saved: Saved, page: number, photos: number[]) =>
  photos.forEach((n, f) => expect(near(saved.pixels[page][f], colourOf(n)), `page ${page + 1}, frame ${f + 1} shows photo ${n + 1}, got ${saved.pixels[page][f]}`).toBe(true));

test("six photos are two pages, and the file holds both, in order", async ({ page }) => {
  await openReward(page, 6);
  const saved = await savePrint(page);
  expect(saved.pages).toBe(2);
  shows(saved, 0, [0, 1, 2, 3]);
  shows(saved, 1, [4, 5, 2, 3]); // the last page is short: the frames it cannot fill keep their older photo
});

test("the file is the same whichever page is on show", async ({ page }) => {
  await openReward(page, 6);
  await page.getByRole("button", { name: "More photos" }).click();
  await expect(page.locator("#print-set")).toHaveText("2/2");
  await expect(page.locator("#collage-grid .polaroid:not([data-away]) img").first()).toHaveAttribute("src", /photo-4/);
  const saved = await savePrint(page);
  expect(saved.pages).toBe(2);
  shows(saved, 0, [0, 1, 2, 3]);
  shows(saved, 1, [4, 5, 2, 3]);
});

for (const count of [11, 24]) {
  test(`${count} photos: every page is in the file, and the file fits an iPhone's canvas`, async ({ page }) => {
    await openReward(page, count);
    const saved = await savePrint(page);
    const pages = Math.ceil(count / 4);
    expect(saved.pages).toBe(pages);
    expect(saved.width * saved.height).toBeLessThanOrEqual(IPHONE_CANVAS);
    expect(saved.width).toBeGreaterThanOrEqual(1000); // still large enough to read
    for (let p = 0; p < pages; p++) shows(saved, p, onPage(count, p));
  });
}

test("four photos are one page, saved at the width it always was", async ({ page }) => {
  await openReward(page, 4);
  const saved = await savePrint(page);
  const w = await page.evaluate(() => (document.getElementById("stage") as HTMLCanvasElement).width);
  expect(saved.pages).toBe(1);
  expect(saved.width).toBe((w + 6) * Math.round(2048 / w));
  shows(saved, 0, [0, 1, 2, 3]);
});
