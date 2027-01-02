// The builder's preview shows the reward: the buyer's own letter or photos, in the engine's real reward screen.
import type { Page } from "@playwright/test";
import { createCard, expect, signUpViaApi, specFor, test } from "./accounts";
import { makeJpeg, makePng, collageSpec, uploadFile } from "./photos";
import { openDesign, preview, readEngine } from "./helpers";

const modes = (page: Page) => page.getByRole("group", { name: "Preview screen" });
const button = (page: Page, name: "Party" | "Reward" | "Lock screen") => modes(page).getByRole("button", { name, exact: true });
const rewardOpen = (page: Page) => readEngine(page, () => (document.getElementById("collage") as HTMLDialogElement).open, null);
const booted = (page: Page) => expect.poll(() => readEngine(page, () => Boolean((window as unknown as { HB?: { game?: unknown } }).HB?.game), null)).toBe(true);

test("Reward shows the buyer's own letter, and Party goes back to the game", async ({ page }) => {
  await openDesign(page);
  await booted(page);
  await page.getByLabel("Name", { exact: true }).fill("Mia");
  await page.getByLabel("Paragraph 1").fill("Mia, you are the best sister there is.");
  await page.getByLabel("Sign-off").fill("Love, Leo");
  await expect(button(page, "Party")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Reward").click();
  await expect(button(page, "Reward")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Party")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await expect(preview(page).locator("#reward-letter")).toContainText("Mia, you are the best sister there is.");
  await expect(preview(page).locator("#reward-letter")).toContainText("Love, Leo");
  await expect(preview(page).locator("#collage-title")).toContainText("Mia");

  await button(page, "Party").click();
  await expect.poll(() => rewardOpen(page)).toBe(false);
  await expect(button(page, "Party")).toHaveAttribute("aria-pressed", "true");
});

test("the game keeps its place when they switch to the reward and back", async ({ page }) => {
  await openDesign(page);
  await booted(page);
  const mark = () => readEngine(page, () => { const w = window as unknown as { __mark?: number }; return (w.__mark ??= Math.random()); }, null);
  const first = await mark();
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await button(page, "Party").click();
  await expect.poll(() => rewardOpen(page)).toBe(false);
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await button(page, "Party").click();
  await expect.poll(() => rewardOpen(page)).toBe(false);
  expect(await mark()).toBe(first); // the same running card: it was never started again
  await expect(page.locator(".preview iframe")).toHaveCount(1);
});

test("an edit while the reward is showing repaints it in place: the party never shows", async ({ page }) => {
  await openDesign(page);
  await booted(page);
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await page.evaluate(() => {
    const w = window as unknown as { gaps: number; titles: string[] };
    w.gaps = 0;
    w.titles = [];
    const look = () => {
      const shown = [...document.querySelectorAll<HTMLIFrameElement>(".preview iframe")].filter((f) => getComputedStyle(f).opacity !== "0" && !f.classList.contains("preview-next"));
      const title = shown.map((f) => f.contentDocument?.querySelector("#collage[open] #collage-title")?.textContent).find((t) => t != null);
      if (title == null) w.gaps++;
      else if (w.titles.at(-1) !== title) w.titles.push(title);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByLabel("Paragraph 1").fill("A new first line, typed while the reward shows.");
  await expect(preview(page).locator("#reward-letter")).toContainText("A new first line, typed while the reward shows.");
  await page.getByLabel("Name", { exact: true }).fill("Leo");
  await expect(preview(page).locator("#collage-title")).toContainText("Leo");
  // the watcher saw the reward from before the edits until the new name, however few frames a slow machine draws
  const titles = () => page.evaluate(() => (window as unknown as { titles: string[] }).titles);
  await expect.poll(async () => (await titles()).at(-1)).toContain("Leo");
  expect((await titles())[0]).not.toContain("Leo");
  expect(await page.evaluate(() => (window as unknown as { gaps: number }).gaps)).toBe(0);
  await expect(button(page, "Reward")).toHaveAttribute("aria-pressed", "true");
});

test("Reward shows the buyer's own photos", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Mia"));
  const srcs = [await uploadFile(page.request, baseURL, card.id, makePng(48, 32, [240, 120, 160]), "image/png"), await uploadFile(page.request, baseURL, card.id, makePng(32, 48, [100, 170, 255]), "image/png")];
  const saved = await page.request.put(`/api/cards/${card.id}`, { headers: { origin: new URL(baseURL!).origin, "content-type": "application/json" }, data: JSON.stringify(collageSpec("Mia", srcs)) });
  expect(saved.status()).toBe(200);

  await openDesign(page, `/design?card=${card.id}`);
  await booted(page);
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  const shown = preview(page).locator("#collage-grid .polaroid:not([data-away]) img");
  await expect(shown.first()).toBeVisible();
  const have = await preview(page).locator(".polaroid img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src")));
  expect(have.sort()).toEqual([...srcs].sort());
});

test("a photo that is on the card twice stays in the builder's list twice, and the reward shows it once", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Mia"));
  await page.goto("/");
  const sky = await makeJpeg(page, 1200, 600), skyAgain = await makeJpeg(page, 600, 300); // the same picture in another file
  const srcs: string[] = [];
  for (const [bytes, type] of [[sky, "image/jpeg"], [makePng(), "image/png"], [skyAgain, "image/jpeg"]] as const) srcs.push(await uploadFile(page.request, baseURL, card.id, bytes, type));
  const saved = await page.request.put(`/api/cards/${card.id}`, { headers: { origin: new URL(baseURL!).origin, "content-type": "application/json" }, data: JSON.stringify(collageSpec("Mia", srcs)) });
  expect(saved.status()).toBe(200);

  await openDesign(page, `/design?card=${card.id}`);
  await booted(page);
  await expect(page.locator(".photos .photo")).toHaveCount(3);
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await expect(preview(page).locator("#collage-grid .is-waiting")).toHaveCount(0);
  const shown = preview(page).locator("#collage-grid img");
  await expect(shown).toHaveCount(2);
  expect(await shown.evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src")))).toEqual(srcs.slice(0, 2));
  expect(await shown.evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
});

test("from the lock screen, Reward leaves the lock and shows the reward, and Lock screen shows the lock again", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await page.getByLabel("Hint", { exact: true }).fill("A TREAT");
  await expect(button(page, "Lock screen")).toBeEnabled();
  await button(page, "Lock screen").click();
  await expect(button(page, "Lock screen")).toHaveAttribute("aria-pressed", "true");
  await expect(preview(page).locator("#lock")).toBeVisible();
  await button(page, "Reward").click();
  await expect(button(page, "Reward")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await expect(button(page, "Lock screen")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Lock screen").click();
  await expect(button(page, "Lock screen")).toHaveAttribute("aria-pressed", "true");
  await expect(preview(page).locator("#lock")).toBeVisible();
  expect(await rewardOpen(page)).toBe(false);
});

test("the Reward switch is there without a password, and only Lock screen waits for one", async ({ page }) => {
  await openDesign(page);
  await expect(button(page, "Reward")).toBeEnabled();
  await expect(button(page, "Lock screen")).toBeDisabled();
});

for (const [width, height, rows] of [[390, 844, 1], [390, 664, 1], [375, 667, 1], [360, 640, 1], [320, 568, 2]] as const) {
  test(`${width}x${height}: the switches are 44 px, nothing overflows, and a focused field is clear of the pinned preview`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openDesign(page);
    const boxes = await modes(page).locator("..").getByRole("button").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { name: el.textContent!.trim(), w: r.width, h: r.height, top: Math.round(r.top) }; }));
    expect(boxes.map((b) => b.name)).toEqual(["Party", "Reward", "Lock screen", "Phone", "Desktop"]);
    for (const b of boxes) {
      expect(b.h, `${b.name} is tall enough`).toBeGreaterThanOrEqual(44);
      expect(b.w, `${b.name} is wide enough`).toBeGreaterThanOrEqual(44);
    }
    expect(new Set(boxes.map((b) => b.top)).size, "rows of switches").toBe(rows);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    const name = page.getByLabel("Name", { exact: true });
    await name.scrollIntoViewIfNeeded();
    const field = (await name.boundingBox())!;
    const pinned = (await page.getByRole("region", { name: "Live preview" }).boundingBox())!;
    expect(field.y).toBeGreaterThanOrEqual(pinned.y + pinned.height - 1);
    // What a focused field is kept below: the rule must be at least as tall as the preview, whether the switches take one row or two.
    expect(await name.evaluate((el) => parseFloat(getComputedStyle(el).scrollMarginTop))).toBeGreaterThanOrEqual(pinned.height);
  });
}

test("desktop: the switches sit on one row beside the device switch", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDesign(page);
  const middles = await modes(page).locator("..").getByRole("button").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }));
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(3); // one row
  await button(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
});
