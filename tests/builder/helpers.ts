// Shared by the builder specs: the draft key, the preview iframe, and a page with no outside network.
import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const DRAFT_KEY = "hbm:draft:v1";

/** Block every host but the app's own, so a missing font or analytics call cannot slow a test. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route((u) => !["127.0.0.1", "localhost"].includes(u.hostname), (route) => route.abort());
    await use(page);
  },
});

/** The live preview: the engine inside the builder's iframe. */
export const preview = (page: Page) => page.frameLocator("iframe[title='Live card preview']");

/** The engine's window inside the preview iframe, for reading `HB`. */
export const engineFrame = (page: Page) => page.frames().find((f) => f.url().includes("/play/"));

/** Open /design and wait until the engine has drawn its first card. */
export async function openDesign(page: Page, path = "/design") {
  await page.goto(path);
  await expect(preview(page).locator("#greeting")).toBeAttached();
}
