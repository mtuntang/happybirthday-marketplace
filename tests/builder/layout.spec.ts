import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, openDesign, preview, test } from "./helpers";

const SHOTS = resolve("test-results/screenshots");
const noHorizontalScroll = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the layout stacks, with the preview above the form, and nothing overflows", async ({ page }) => {
    await page.goto("/");
    expect(await noHorizontalScroll(page)).toBe(true);

    await openDesign(page);
    expect(await noHorizontalScroll(page)).toBe(true);
    const frame = await page.locator("iframe[title='Live card preview']").boundingBox();
    const title = await page.getByRole("heading", { name: "Design your card" }).boundingBox();
    expect(frame && title && frame.y + frame.height <= title.y).toBe(true);
    expect(frame!.width).toBeLessThanOrEqual(390);
  });

  test("the preview stays in view above the form, so typing a name shows the card change", async ({ page }) => {
    await openDesign(page);
    const name = page.getByLabel("Name", { exact: true });
    await page.getByLabel("Wish").scrollIntoViewIfNeeded(); // well below the first screen
    await page.getByLabel("Sign-off").scrollIntoViewIfNeeded();
    const frame = (await page.locator("iframe[title='Live card preview']").boundingBox())!;
    expect(frame.y).toBeGreaterThanOrEqual(0); // still on screen after scrolling
    expect(frame.y + frame.height).toBeLessThanOrEqual(844 * 0.4); // and short: it leaves most of the screen to the form
    expect(frame.height).toBeGreaterThanOrEqual(150); // but big enough to read

    await name.scrollIntoViewIfNeeded();
    const field = (await name.boundingBox())!;
    const pinned = (await page.getByRole("region", { name: "Live preview" }).boundingBox())!;
    expect(field.y).toBeGreaterThanOrEqual(pinned.y + pinned.height); // the field is not hidden under the preview or its border
    await name.fill("Pip");
    await expect(preview(page).locator("#greeting")).toContainText(/pip/i);
  });
});

test("on desktop the preview sits beside the form", async ({ page }) => {
  await openDesign(page);
  const frame = await page.locator("iframe[title='Live card preview']").boundingBox();
  const title = await page.getByRole("heading", { name: "Design your card" }).boundingBox();
  expect(frame && title && frame.x >= title.x + title.width / 2).toBe(true);
  expect(await noHorizontalScroll(page)).toBe(true);
});

// Pictures for a human look: `test-results/screenshots/{landing,design}-{desktop,phone}.png`.
for (const [size, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`screenshots: ${size}`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.screenshot({ path: `${SHOTS}/landing-${size}.png`, fullPage: true });

    await openDesign(page);
    await page.getByLabel("Name", { exact: true }).fill("Sam");
    await page.getByLabel("Age (optional)").fill("7");
    await page.getByLabel("From", { exact: true }).fill("Alex");
    await expect(preview(page).locator("#greeting")).toContainText(/sam/i);
    await page.screenshot({ path: `${SHOTS}/design-${size}.png`, fullPage: true });
  });
}
