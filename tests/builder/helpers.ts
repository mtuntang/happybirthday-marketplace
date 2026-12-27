// Shared by the builder specs: the draft key, the preview iframe, and a page with no outside network.
import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const DRAFT_KEY = "hbm:draft:v1";

/** An address on another website. Not a `blob:` one: it has no host, and WebKit asks the route about it, so a picked video would not load. */
export const isOutside = (u: URL) => u.protocol.startsWith("http") && !["127.0.0.1", "localhost"].includes(u.hostname);

/** Block every host but the app's own, so a missing font or analytics call cannot slow a test. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(isOutside, (route) => route.abort());
    await use(page);
  },
});

/** The live preview: the engine inside the builder's iframe. */
export const preview = (page: Page) => page.frameLocator("iframe[title='Live card preview']");

/**
 * Read from the engine's window inside the preview. The iframe reloads on every valid edit, so a read
 * can land on a frame that is going away. That gives `undefined`, and `expect.poll` tries again.
 */
export async function readEngine<A, T>(page: Page, read: (arg: A) => T, arg: A): Promise<T | undefined> {
  try {
    return await page.frames().find((f) => f.url().includes("/play/"))?.evaluate(read as (arg: unknown) => T, arg);
  } catch {
    return undefined;
  }
}

/** Open /design and wait until the engine has drawn its first card. */
export async function openDesign(page: Page, path = "/design") {
  await page.goto(path);
  await expect(preview(page).locator("#greeting")).toBeAttached();
}
