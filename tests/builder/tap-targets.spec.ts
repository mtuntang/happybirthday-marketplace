// Phone tap targets: every control in the builder and on the dashboard is at least 44 x 44 CSS px at 375 px wide.
// WCAG 2.5.5 Target Size (Enhanced), https://www.w3.org/WAI/WCAG21/Understanding/target-size.html, asks for 44 by 44 CSS pixels,
// and Apple's Human Interface Guidelines, https://developer.apple.com/design/human-interface-guidelines/accessibility#Buttons,
// give 44 by 44 points. A link inside a sentence is exempt in WCAG ("Inline"), so those are not measured.
import { mkdirSync } from "node:fs";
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

const tooSmall = (boxes: Box[]) => boxes.filter((b) => b.width < MIN - 0.01 || b.height < MIN - 0.01).map((b) => `${b.what} is ${b.width.toFixed(1)} x ${b.height.toFixed(1)}`);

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
