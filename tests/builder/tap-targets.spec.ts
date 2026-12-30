// Phone tap targets: every control in the builder and on the dashboard is at least 44 x 44 CSS px at 375 px wide.
// WCAG 2.5.5 Target Size (Enhanced), https://www.w3.org/WAI/WCAG21/Understanding/target-size.html, asks for 44 by 44 CSS pixels,
// and Apple's Human Interface Guidelines, https://developer.apple.com/design/human-interface-guidelines/accessibility#Buttons,
// give 44 by 44 points. A link inside a sentence is exempt in WCAG ("Inline"), so those are not measured.
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { cardPrefix } from "../../packages/spec/src";
import { api, createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { openDesign } from "./helpers";
import { bucket, collageSpec, makePng, uploadFile } from "./photos";

const SHOTS = resolve("test-results/screenshots");
const MIN = 44;

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

type Box = { what: string; width: number; height: number };

/**
 * What a finger lands on, for every visible control under `root` (the builder by default). A radio, a checkbox and
 * the file picker are small or invisible themselves, so the label that wraps them is the target.
 */
async function measure(page: Page, root = ".builder"): Promise<Box[]> {
  return page.evaluate((root) => {
    const controls = [...document.querySelectorAll<HTMLElement>(`${root} :is(button, a[href], input, textarea, select, summary)`)];
    const seen = new Set<Element>();
    const boxes: Box[] = [];
    for (const el of controls) {
      if (el instanceof HTMLInputElement && el.type === "hidden") continue;
      if (el.matches("a") && el.closest("p, li") && !el.matches(".btn")) continue; // inline link: exempt
      const target = (el.matches("input[type=radio], input[type=checkbox], input[type=file]") ? el.closest("label") : null) ?? el;
      if (seen.has(target)) continue;
      seen.add(target);
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue; // not rendered
      const name = target.getAttribute("aria-label") ?? target.textContent?.trim().slice(0, 30) ?? "";
      boxes.push({ what: `${target.tagName.toLowerCase()}${target.className ? "." + String(target.className).trim().replace(/\s+/g, ".") : ""} "${name}"`, width: rect.width, height: rect.height });
    }
    return boxes;
  }, root);
}

const PROBE = 0.2; // what the reward's walk below can miss, in px: a tenth at each end
const tooSmall = (boxes: Box[], slack = 0) => boxes.filter((b) => b.width < MIN - 0.01 - slack || b.height < MIN - 0.01 - slack).map((b) => `${b.what} is ${b.width.toFixed(1)} x ${b.height.toFixed(1)}`);

async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

test("a signed-out letter with a password: buttons, radio labels and inputs are 44 px", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await expect(page.getByLabel("Hint")).toBeVisible();
  await page.getByRole("button", { name: "Add paragraph" }).click(); // a second paragraph shows the Remove button
  const boxes = await measure(page);
  expect(boxes.length).toBeGreaterThan(20); // it found the form, not an empty page
  expect(tooSmall(boxes)).toEqual([]);
  await shoot(page, "builder-letter-phone");
});

test("a signed-in collage with photos and a refused file: Up, Down, Remove, Wide, Add photos and Dismiss are 44 px", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  try {
    const srcs = [await uploadFile(page.request, baseURL, card.id, makePng(), "image/png"), await uploadFile(page.request, baseURL, card.id, makePng(40, 40, [100, 170, 255]), "image/png")];
    expect((await api(page.request, baseURL).put(card.id, collageSpec("Maya", srcs))).status()).toBe(200);

    await openDesign(page, `/design?card=${card.id}`);
    await expect(page.locator(".photos .photo")).toHaveCount(2);
    await page.getByLabel("Add photos").setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>") });
    await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();

    const boxes = await measure(page);
    for (const label of ["Move photo 1 down", "Move photo 2 up", "Remove photo 1", "Wide", "Add photos", "Dismiss"]) expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
    expect(tooSmall(boxes)).toEqual([]);
    await page.locator(".collage-editor").scrollIntoViewIfNeeded();
    await shoot(page, "builder-collage-phone");
  } finally {
    await bucket.deleteAssets(cardPrefix(card.id));
  }
});

test("the site header, signed out and signed in: the logo, its links and Sign out are 44 px", async ({ page, baseURL }) => {
  await page.goto("/");
  let boxes = await measure(page, ".site-header");
  for (const label of ["Pixel Party", "Sign in", "Sign up"]) expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
  expect(tooSmall(boxes)).toEqual([]);

  await signUpViaApi(page.request, baseURL);
  await page.goto("/dashboard");
  boxes = await measure(page, ".site-header");
  for (const label of ["My Cards", "Sign out"]) expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
  expect(tooSmall(boxes)).toEqual([]);
});

test("the dashboard: New card, Edit and the buttons that send a card are 44 px", async ({ page, baseURL }) => {
  await page.addInitScript(() => { navigator.share = async () => {}; });
  await signUpViaApi(page.request, baseURL);
  await createCard(page.request, baseURL, specFor("Mia")); // a draft shows New card and Edit
  const live = await createCard(page.request, baseURL, specFor("Sam"));
  seed("pay", live.id, 0); // a live card adds the buttons that send it

  await page.goto("/dashboard");
  await expect(page.locator(".card-row")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Email it" })).toBeVisible();
  const boxes = await measure(page, "main");
  for (const label of ["New card", "Edit", "Payment", "Copy link", "Share", "Email it"]) expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
  expect(tooSmall(boxes)).toEqual([]);
  for (const link of await page.locator(".card-more a").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(MIN); // `measure` takes a link in a list for an inline one
  await shoot(page, "dashboard-phone");
});

/**
 * The reward screen of a card with `count` stored photos, the way a recipient meets it. The engine is the static page under /play,
 * and its stored photos answer from the sample files.
 */
async function openReward(page: Page, reward: unknown) {
  const spec = JSON.parse(readFileSync("apps/web/public/play/fixtures/demo.json", "utf8"));
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...spec, message: { body: "", from: "Mia" }, reward } }));
  await page.route("**/assets/cards/**", (route) => route.fulfill({ body: readFileSync("apps/web/public/sample/dog.webp"), contentType: "image/webp" }));
  await page.goto("/play/?spec=fixtures/inline.json");
  await page.waitForFunction(() => Boolean((window as any).HB?.game));
  await page.evaluate(() => (window as any).HB.ui.unlockReward());
  await expect(page.locator("#collage")).toBeVisible();
  await page.waitForTimeout(1500); // the print slides out of its slot
}

/**
 * The part of the screen that really answers a tap on each control of the reward. A tap area may reach beyond what is drawn,
 * but a neighbour's area takes its share, so measure what answers: walk out from the middle of the control, a tenth of a pixel
 * at a time, along the row and along the column, for as long as `elementFromPoint` still gives that control.
 */
async function reachOf(page: Page): Promise<Box[]> {
  return page.evaluate(() => {
    const out: { what: string; width: number; height: number }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("#collage :is(button, a[href])")) {
      if (!el.offsetParent || el.closest("[data-away]")) continue;
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const answers = (x: number, y: number) => { const hit = document.elementFromPoint(x, y); return !!hit && el.contains(hit); };
      const run = (dx: number, dy: number) => { let n = 0; while (n < 1000 && answers(cx + dx * n / 10, cy + dy * n / 10)) n++; return Math.max(0, n - 1) / 10; };
      out.push({ what: `${el.getAttribute("aria-label") ?? el.textContent?.trim()}`, width: run(-1, 0) + run(1, 0), height: run(0, -1) + run(0, 1) });
    }
    return out;
  });
}

for (const width of [390, 320]) {
  test.describe(`the reward screen at ${width} px wide`, () => {
    test.use({ viewport: { width, height: 844 } });
    const photos = (count: number) => ({ kind: "collage", items: Array.from({ length: count }, (_, i) => ({ src: `/assets/cards/e73dd888-75f6-4908-924e-168d9bd420ba/photo-${i}.webp`, alt: `Photo ${i + 1} for Sam` })) });

    test("photos to keep: Save on each photo, the arrows, the shape buttons, Save print, Save GIF, Download all, Close and Make a card are 44 px", async ({ page }) => {
      await openReward(page, photos(6));
      const boxes = await reachOf(page);
      for (const label of ["Save photo 1", "Earlier photos", "More photos", "Portrait", "Landscape", "Save print", "Save GIF", "Download all", "Close", "Make a card for someone"]) {
        expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
      }
      expect(tooSmall(boxes, PROBE)).toEqual([]);
    });

    test("a letter: the buttons are 44 px", async ({ page }) => {
      await openReward(page, { kind: "letter", paragraphs: ["Happy birthday, Sam!"], sign: "with love" });
      const boxes = await reachOf(page);
      for (const label of ["Portrait", "Save print", "Save GIF", "Close"]) expect(boxes.some((b) => b.what.includes(label)), `${label} was measured`).toBe(true);
      expect(tooSmall(boxes, PROBE)).toEqual([]);
    });
  });
}
