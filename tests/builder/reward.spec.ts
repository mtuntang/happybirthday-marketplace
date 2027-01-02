// The landing page's reward choice: the demo opens the engine's real reward screen, filled with the sample.
import type { Page } from "@playwright/test";
import { createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { DRAFT_KEY, openDesign, preview, readEngine } from "./helpers";

const choice = (page: Page, name: "Letter" | "Photos & videos") => page.getByRole("group", { name: "Reward", exact: true }).locator("label.pack", { hasText: name });
const screens = (page: Page) => page.getByRole("group", { name: "Demo screen" });
const pressed = (page: Page, name: "Party" | "Reward") => screens(page).getByRole("button", { name, exact: true });
const rewardOpen = (page: Page) => readEngine(page, () => (document.getElementById("collage") as HTMLDialogElement).open, null);

async function landing(page: Page) {
  await page.goto("/");
  await expect(preview(page).locator("#greeting")).toBeAttached();
  await expect.poll(() => readEngine(page, () => Boolean((window as unknown as { HB?: { game?: unknown } }).HB?.game), null)).toBe(true);
}

test("Photos & videos opens the real reward with the sample photos and the typed name", async ({ page }) => {
  await landing(page);
  await page.getByLabel("Their name").fill("Mia");
  await choice(page, "Photos & videos").click();

  await expect(preview(page).locator("#collage")).toBeVisible();
  await expect(preview(page).locator("#collage-title")).toHaveText("Happy Birthday, Mia ♥");
  await expect(preview(page).locator(".polaroid")).toHaveCount(11);
  // The second is the clip: a <video> in the engine's own frame. Playwright's Chromium has no H.264, so playback is checked in Chrome (see the PR).
  const clip = preview(page).locator(".polaroid.is-clip video");
  await expect(clip).toHaveCount(1);
  await expect(clip).toHaveAttribute("src", "/sample/candles.mp4");
  await expect(clip).toHaveAttribute("aria-label", "Blowing on trick candles that will not go out, and laughing");
  expect(await preview(page).locator(".print-stack").nth(1).locator(".polaroid").first().evaluate((el) => el.classList.contains("is-clip"))).toBe(true);
  const photos = preview(page).locator(".polaroid img");
  await expect(photos).toHaveCount(10);
  await expect.poll(() => photos.evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).naturalWidth > 0).every(Boolean))).toBe(true);
  await expect(pressed(page, "Reward")).toHaveAttribute("aria-pressed", "true");
  await expect(preview(page).locator("#make-one")).toBeHidden(); // for a recipient; here it would open the site inside the demo

  // Nothing was earned: the goal count is the engine's own, and the unlock never ran.
  expect(await readEngine(page, () => (window as unknown as { HB: { game: { goals(): Set<string> } } }).HB.game.goals().size, null)).toBe(0);
  expect(await readEngine(page, () => document.getElementById("btn-reward")!.getAttribute("aria-disabled"), null)).toBe("true");

  await choice(page, "Letter").click();
  await expect(preview(page).locator("#reward-letter p").first()).toBeVisible();
});

test("more than four photos take turns in the four frames, and another scenery goes on from the same moment in the same shape", async ({ page }) => {
  await landing(page);
  await choice(page, "Photos & videos").click();
  const view = preview(page);
  const shown = () => view.locator("#collage-grid .polaroid:not([data-away]) :is(img, video)").evaluateAll((els) => els.map((el) => /([a-z]+)\.\w+$/.exec(el.getAttribute("src")!)![1]));
  await expect.poll(shown).toEqual(["dog", "candles", "beach", "noodles"]);
  await expect.poll(shown, { timeout: 15_000 }).toEqual(["cookies", "karaoke", "cake", "selfie"]);
  await expect(view.locator("#collage button")).toHaveText(["Tall", "Wide", "Save", "Close"]); // nothing to turn the photos by hand

  await view.getByRole("button", { name: "Wide" }).click();
  await expect.poll(shown, { timeout: 15_000 }).toEqual(["roadtrip", "hike", "watermelon", "selfie"]); // eleven photos: the last frame keeps its older one
  const moment = async () => ({ at: await readEngine(page, () => (window as unknown as { HB: { ui: { rewardView(): { at: number } } } }).HB.ui.rewardView().at, null) ?? NaN, ms: Date.now() });
  const before = await moment();
  await page.getByRole("group", { name: "Scenery", exact: true }).locator("label.pack", { hasText: "Snowy night" }).click();
  await expect.poll(() => readEngine(page, () => (window as unknown as { HB: { pack: { scenery: { id: string } } } }).HB.pack.scenery.id, null)).toBe("snowy-night");
  const after = await moment(), ROUND = 90; // three shots of 30 frames of 100 ms
  const off = (((after.at - before.at - (after.ms - before.ms) / 100) % ROUND) + ROUND) % ROUND;
  expect(Math.min(off, ROUND - off), "frames away from where the loop would be").toBeLessThan(15);
  await expect(view.getByRole("button", { name: "Wide" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(shown, { timeout: 15_000 }).toEqual(["dog", "candles", "beach", "noodles"]); // and round again
});

test("a tall print is all on screen in the Desktop demo, with its buttons beside it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await landing(page);
  await page.getByRole("group", { name: "Preview on" }).getByRole("button", { name: "Desktop" }).click();
  await choice(page, "Photos & videos").click();
  await preview(page).getByRole("button", { name: "Tall" }).click();
  const fits = () => readEngine(page, () => {
    const tray = document.querySelector(".print-tray")!, print = document.getElementById("print")!.getBoundingClientRect(), close = document.querySelector("#collage [data-close]")!.getBoundingClientRect();
    return { tall: print.height > print.width, scrolls: tray.scrollHeight > tray.clientHeight, inside: print.top >= 0 && print.bottom <= innerHeight, beside: close.left > print.right && close.right <= innerWidth };
  }, null);
  await expect.poll(fits).toEqual({ tall: true, scrolls: false, inside: true, beside: true });
});

test("the pet holds its spot while the reward is open, so a saved loop ends where it began", async ({ page }) => {
  await landing(page);
  await choice(page, "Photos & videos").click();
  await expect(preview(page).locator("#collage")).toBeVisible();
  // send it walking, the way a trick or a game would, and follow it for a second
  const walked = () => readEngine(page, async () => {
    const { hero } = (window as unknown as { HB: { game: { debug: { hero: { x: number; target: number | null; state: string } } } } }).HB.game.debug;
    const from = hero.x;
    let far = 0;
    for (let i = 0; i < 10; i++) {
      Object.assign(hero, { target: 4, state: "walk" });
      await new Promise((r) => setTimeout(r, 100));
      far = Math.max(far, Math.abs(hero.x - from));
    }
    return far;
  }, null);
  expect(await walked()).toBe(0);
  await pressed(page, "Party").click();
  await expect.poll(() => rewardOpen(page)).toBe(false);
  expect(await walked()).toBeGreaterThan(5); // and it is free again afterwards
});

test("Letter shows a short sample letter, and choosing it again opens it again", async ({ page }) => {
  await landing(page);
  await choice(page, "Letter").click();
  const letter = preview(page).locator("#reward-letter p");
  await expect(letter.first()).toBeVisible();
  expect(await letter.count()).toBeLessThanOrEqual(3); // two paragraphs and the sign-off
  await expect(preview(page).locator("#reward-letter")).toContainText("with love");

  await preview(page).getByRole("button", { name: "Close" }).click();
  await expect.poll(() => rewardOpen(page)).toBe(false);
  await choice(page, "Letter").click(); // already the chosen one
  await expect.poll(() => rewardOpen(page)).toBe(true);
});

test("the demo stays on its screen and device when the card changes, and the switch goes both ways", async ({ page }) => {
  await landing(page);
  const device = page.getByRole("group", { name: "Preview on" });
  await device.getByRole("button", { name: "Phone" }).click();
  await choice(page, "Photos & videos").click();
  await expect(preview(page).locator("#collage")).toBeVisible();

  // Every frame from here on: the card on screen must never be one without its reward open.
  await page.evaluate(() => {
    const w = window as unknown as { partySeen: number };
    w.partySeen = 0;
    const look = () => {
      const card = document.querySelector<HTMLIFrameElement>("iframe[title='Live card preview']")?.contentDocument;
      if (card?.getElementById("collage") && !card.querySelector("#collage[open]")) w.partySeen++;
      requestAnimationFrame(look);
    };
    look();
  });
  const shows = (kind: string, id: string) => expect.poll(() => readEngine(page, (k) => (window as unknown as { HB: { pack: Record<string, { id: string }> } }).HB.pack[k]?.id, kind)).toBe(id);
  for (const [group, label, kind, id] of [["Scenery", "Snowy night", "scenery", "snowy-night"], ["Occasion", "Christmas", "occasion", "christmas"], ["Character", "Cat", "character", "cat"]] as const) {
    await page.getByRole("group", { name: group, exact: true }).locator("label.pack", { hasText: label }).click();
    await shows(kind, id);
    expect(await rewardOpen(page)).toBe(true);
    await expect(pressed(page, "Reward")).toHaveAttribute("aria-pressed", "true");
    await expect(device.getByRole("button", { name: "Phone" })).toHaveAttribute("aria-pressed", "true");
  }
  expect(await page.evaluate(() => (window as unknown as { partySeen: number }).partySeen)).toBe(0);
  await preview(page).getByRole("button", { name: "Close" }).click(); // closed inside the game: the switch follows
  await expect(pressed(page, "Party")).toHaveAttribute("aria-pressed", "true");
  await pressed(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await pressed(page, "Party").click();
  await expect.poll(() => rewardOpen(page)).toBe(false);

  await pressed(page, "Reward").click();
  await expect.poll(() => rewardOpen(page)).toBe(true);
  await page.getByLabel("Their name").fill("Zed");
  await expect.poll(() => readEngine(page, () => (window as unknown as { HB: { params: { name: string } } }).HB.params.name, null)).toBe("Zed");
  expect(await rewardOpen(page)).toBe(true);

  await pressed(page, "Party").click(); // and a card on its party stays there
  await expect.poll(() => rewardOpen(page)).toBe(false);
  await page.getByRole("group", { name: "Scenery", exact: true }).locator("label.pack", { hasText: "Beach sunset" }).click();
  await shows("scenery", "beach-sunset");
  expect(await rewardOpen(page)).toBe(false);
});

test("choosing with the keyboard leaves focus and scroll where they were", async ({ page }) => {
  await landing(page);
  const letter = page.getByRole("radio", { name: "Letter", exact: true });
  await letter.focus();
  const before = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("Space");
  await expect(preview(page).locator("#reward-letter p").first()).toBeVisible();
  await expect(letter).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await page.keyboard.press("ArrowRight"); // the next radio: Photos & videos
  await expect(preview(page).locator(".polaroid img").first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "Photos & videos", exact: true })).toBeFocused();
});

test("the sample never reaches the /design link, a draft or any request that saves", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && writes.push(`${r.method()} ${r.url()}`));
  await landing(page);
  await page.getByLabel("Their name").fill("Mia");
  await choice(page, "Photos & videos").click();
  await expect(preview(page).locator(".polaroid")).toHaveCount(11);
  await choice(page, "Letter").click();
  await expect(preview(page).locator("#reward-letter p").first()).toBeVisible();

  const links = await page.getByRole("link", { name: /Continue with this card|Design your card/ }).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(links.length).toBeGreaterThan(1);
  for (const href of links) expect(decodeURIComponent(href)).not.toMatch(/sample|reward|letter|collage/i);
  const stored = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage].map((s) => Object.entries(s))));
  expect(await stored()).not.toContain("/sample/");

  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page.locator("#name")).toHaveValue("Mia");
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)).not.toBeNull();
  expect(await stored()).not.toContain("/sample/");
  const draft = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY))!);
  expect(draft.reward.kind).toBe("letter");
  expect(draft.reward.paragraphs.join(" ")).not.toContain("I wanted to tell you something");
  expect(writes).toEqual([]);
});

test("a normal card cannot open its reward early", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Zed"));
  seed("pay", card.id);
  // `?preview&attract` are the demo's own parameters. On a served card they change nothing: it carries its spec.
  await page.goto(`/c/${card.slug}?preview&attract`);
  await page.waitForFunction(() => Boolean((window as unknown as { HB?: { game?: unknown } }).HB?.game));
  const ui = await page.evaluate(() => Object.keys((window as unknown as { HB: { ui: object; preview?: boolean } }).HB.ui));
  expect(ui).not.toContain("previewReward");
  expect(ui).not.toContain("closeDialogs");
  expect(await page.evaluate(() => (window as unknown as { HB: { preview?: boolean } }).HB.preview)).toBeUndefined();

  await page.locator("#btn-reward").click({ force: true }); // aria-disabled: it explains the goals instead
  await expect(page.locator("#goals")).toBeVisible();
  await expect(page.locator("#collage")).not.toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { HB: { game: { goals(): Set<string> } } }).HB.game.goals().size)).toBe(0);
  await page.evaluate(() => window.postMessage({ type: "hb:spec", spec: {} }, location.origin)); // the preview's handshake is not listening
  await expect(page.locator("#collage")).not.toBeVisible();
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("after a tap the demo is on screen showing the reward, and nothing overflows", async ({ page }) => {
    await landing(page);
    await choice(page, "Letter").scrollIntoViewIfNeeded();
    await choice(page, "Letter").tap();
    await expect(preview(page).locator("#reward-letter p").first()).toBeVisible();
    const frame = (await page.locator("iframe[title='Live card preview']").boundingBox())!;
    expect(frame.y).toBeGreaterThanOrEqual(0);
    expect(frame.y + frame.height).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

// Keep the builder's own preview as it was: it has no reward switch.
test("the builder's preview still has Party and Lock screen, not Party and Reward", async ({ page }) => {
  await openDesign(page);
  await expect(page.getByRole("group", { name: "Preview screen" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Demo screen" })).toHaveCount(0);
});
