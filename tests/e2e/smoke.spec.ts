import { expect, test, type Browser } from "@playwright/test";
import { openCard } from "./card";
import { advance, distinctColors, readCanvas, SEED } from "./determinism";
import { enterPassword, unlock } from "./unlock";

const SITE = "fixtures/site.json"; // exact COCONUT, opens Oct 12 2026
const PARTY_SECONDS = 4;

test("lock screen shows", async ({ page }) => {
  await openCard(page, SITE);
  await advance(page, 500);
  await expect(page.locator("#lock")).toBeVisible();
  await expect(page.locator("#lock-title")).toHaveText("A PRESENT FOR YOU!");
  await expect(page.locator("#lock-count")).toContainText("OPENS IN 10D");
  expect(await distinctColors(page, "#lock-canvas")).toBeGreaterThan(5);
});

test("wrong password shows the error and stays locked", async ({ page }) => {
  await openCard(page, SITE);
  await enterPassword(page, "WRONG");
  await expect(page.locator("#keybox-err")).toHaveText("NOPE! TRY AGAIN");
  await expect(page.locator("#lock")).toBeVisible();
});

test("COCONUT reaches the party", { tag: "@safari" }, async ({ page }) => {
  await openCard(page, SITE);
  await unlock(page);
  await advance(page, 1000);
  await expect(page.locator("#greeting")).toHaveText("Happy Birthday!");
  await expect(page).toHaveTitle("Happy Birthday!");
  await expect(page.locator("#stage")).toBeVisible();
  expect(await distinctColors(page, "#stage")).toBeGreaterThan(10);

  const before = await readCanvas(page, "#stage");
  await advance(page, 500);
  const after = await readCanvas(page, "#stage");
  expect(after.png.equals(before.png), "the party canvas animates").toBe(false);
});

/** A fresh browser context per run, so no state is shared between the two. */
async function run(browser: Browser, step: "lock" | "party", seed = SEED) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-US",
    baseURL: test.info().project.use.baseURL,
  });
  try {
    const page = await context.newPage();
    await openCard(page, SITE, { seed });
    if (step === "lock") {
      await advance(page, 3000);
      return await readCanvas(page, "#lock-canvas");
    }
    await unlock(page);
    await advance(page, PARTY_SECONDS * 1000);
    return await readCanvas(page, "#stage");
  } finally {
    await context.close();
  }
}

for (const step of ["lock", "party"] as const) {
  test(`determinism: same seed and clock give identical ${step} pixels`, async ({ browser }) => {
    const a = await run(browser, step);
    const b = await run(browser, step);
    expect(a.png.length).toBeGreaterThan(200);
    expect([b.width, b.height]).toEqual([a.width, a.height]);
    expect(b.png.equals(a.png), `${step} canvas differs between runs`).toBe(true);
  });
}

test("determinism check has teeth: a different seed gives different pixels", async ({ browser }) => {
  const a = await run(browser, "party");
  const b = await run(browser, "party", SEED + 1);
  expect(b.png.equals(a.png)).toBe(false);
});
