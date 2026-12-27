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

  for (const path of ["/", "/design"])
    test(`${path}: the demo goes full screen and back, on the same card and at the same place on the page`, async ({ page }) => {
      await page.goto(path);
      await expect(preview(page).locator("#greeting")).toBeAttached();
      await page.getByText("Character", { exact: true }).evaluate((e) => e.scrollIntoView({ block: "end" }));
      const before = await page.evaluate(() => scrollY);
      const frame = page.locator("iframe[title='Live card preview']");
      await frame.evaluate((f: HTMLIFrameElement) => Object.assign(f.contentWindow!, { sameCard: true })); // gone if the card restarts
      await page.locator(".device").evaluate((d) => Promise.all(d.getAnimations().map((a) => a.finished))); // it slides in as the page loads
      const place = async () => Object.values((await frame.boundingBox())!).map(Math.round);
      const small = await place();

      const open = page.getByRole("button", { name: "Full screen", exact: true });
      const exit = page.getByRole("button", { name: "Exit full screen" });
      for (const close of [() => exit.tap(), () => page.evaluate(() => history.back()), () => page.keyboard.press("Escape")]) {
        await open.tap();
        await expect(exit).toBeInViewport();
        await expect.poll(async () => (await frame.boundingBox())!.width).toBe(390);
        const full = (await frame.boundingBox())!;
        expect(full.y + full.height).toBe(844);
        expect(full.y).toBeLessThan(80); // only the bar is above it

        await close();
        await expect(open).toBeInViewport();
        await expect.poll(place).toEqual(small);
        expect(await page.evaluate(() => scrollY)).toBe(before);
        expect(new URL(page.url()).pathname).toBe(path);
      }
      expect(await frame.evaluate((f: HTMLIFrameElement) => (f.contentWindow as unknown as { sameCard?: boolean }).sameCard)).toBe(true);
    });

  test("on the smallest phones every switch of the demo is on screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    for (const name of ["Party", "Reward", "Phone", "Desktop", "Full screen"]) {
      const box = (await page.getByRole("region", { name: "Live preview" }).getByRole("button", { name, exact: true }).boundingBox())!;
      expect(box.x + box.width, name).toBeLessThanOrEqual(320);
    }
  });
});

test("on desktop the preview sits beside the form", async ({ page }) => {
  await openDesign(page);
  const frame = await page.locator("iframe[title='Live card preview']").boundingBox();
  const title = await page.getByRole("heading", { name: "Design your card" }).boundingBox();
  expect(frame && title && frame.x >= title.x + title.width / 2).toBe(true);
  await expect(page.getByRole("button", { name: "Full screen" })).toBeHidden(); // the preview is already large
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
