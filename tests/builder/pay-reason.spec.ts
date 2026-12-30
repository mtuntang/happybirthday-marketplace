// "Continue to checkout" must say why it is grey, next to the button, and take the buyer to the box to fix.
import type { Page } from "@playwright/test";
import { createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { openDesign } from "./helpers";
import { makePng } from "./photos";

const checkoutButton = (page: Page) => page.getByRole("button", { name: "Continue to checkout" });
const why = (page: Page) => page.locator("#checkout-why");
const nameField = (page: Page) => page.getByLabel("Name", { exact: true });
const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.id);

/** The box is on screen, and not under the pinned preview. */
async function expectClearOfPreview(page: Page, id: string) {
  const box = await page.evaluate((id) => {
    const r = document.getElementById(id)!.getBoundingClientRect();
    const preview = document.querySelector(".builder .preview")!.getBoundingClientRect();
    const pinned = innerWidth < 900; // the preview is pinned to the top of a phone
    return { top: r.top, bottom: r.bottom, previewBottom: pinned ? preview.bottom : 0, height: innerHeight };
  }, id);
  expect(box.top).toBeGreaterThanOrEqual(box.previewBottom - 1);
  expect(box.bottom).toBeLessThanOrEqual(box.height);
}

for (const [label, viewport] of [["a phone", { width: 390, height: 844 }], ["a small phone", { width: 320, height: 568 }], ["a desktop", { width: 1280, height: 800 }]] as const) {
  test.describe(label, () => {
    test.use({ viewport, isMobile: viewport.width < 700, hasTouch: viewport.width < 700 });

    test("a character that the game cannot draw: the button is grey, says which box, and the link goes to it", async ({ page, baseURL }) => {
      await signUpViaApi(page.request, baseURL, "Sam");
      await openDesign(page);
      await nameField(page).fill("Sam~");
      await expect(checkoutButton(page)).toBeDisabled();
      await expect(why(page)).toContainText("Fix Name to continue");
      await expect(why(page)).toContainText("The pixel font cannot draw");
      // It sits by the button, before the price line.
      const [button, reason, note] = await Promise.all(["button.btn-big", "#checkout-why", "#checkout-note"].map((s) => page.locator(s).boundingBox()));
      expect(reason!.y).toBeGreaterThanOrEqual(button!.y + button!.height - 1);
      expect(reason!.y + reason!.height).toBeLessThanOrEqual(note!.y + 1);

      const go = why(page).getByRole("button", { name: "Go to Name" });
      expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await go.click();
      expect(await focusedId(page)).toBe("name");
      await page.waitForTimeout(500); // the browser finishes scrolling
      await expectClearOfPreview(page, "name");

      await nameField(page).fill("Sam");
      await expect(why(page)).toHaveCount(0);
      await expect(checkoutButton(page)).toBeEnabled();
    });
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("an empty extra paragraph is named, and the link goes to that paragraph", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await expect(checkoutButton(page)).toBeDisabled();
    await expect(why(page)).toContainText("Fix Paragraph 2 to continue");
    await why(page).getByRole("button", { name: "Go to Paragraph 2" }).click();
    expect(await focusedId(page)).toBe("paragraph-1");
    await page.waitForTimeout(500);
    await expectClearOfPreview(page, "paragraph-1");
  });

  test("with two problems the first one on the page is named, then the next", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByRole("button", { name: "Add paragraph" }).click();
    await nameField(page).fill("Sam~");
    await expect(why(page)).toContainText("Fix Name to continue");
    await nameField(page).fill("Sam");
    await expect(why(page)).toContainText("Fix Paragraph 2 to continue");
  });

  test("a password with no hint names the hint", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByLabel("Password (optional)").fill("coconut");
    await expect(why(page)).toContainText("Fix Hint to continue");
    await why(page).getByRole("button", { name: "Go to Hint" }).click();
    expect(await focusedId(page)).toBe("password-hint");
    await page.getByLabel("Hint").fill("A fruit");
    await expect(why(page)).toHaveCount(0);
  });

  test("a too long wish is named with the wish's own words", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByLabel("Wish").fill("x".repeat(241));
    await expect(why(page)).toContainText("Fix Wish to continue: At most 240 characters");
  });

  test("photos and clips with no photo yet: it says to add one, and the link reaches the picker", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByRole("radio", { name: /Photos & clips/ }).click();
    await expect(page.getByLabel("Add photos & clips")).toBeAttached();
    await expect(checkoutButton(page)).toBeDisabled();
    await expect(why(page)).toContainText("Add a photo or clip to continue.");
    await why(page).getByRole("button", { name: "Add photos" }).click();
    expect(await focusedId(page)).toBe("collage-add");
  });

  test("an upload that is still running: it says to wait, and the button works again after it", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.getByRole("radio", { name: /Photos & clips/ }).click();
    const bucketPort = new URL(process.env.S3_ENDPOINT!).port;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route((url) => url.port === bucketPort, async (route) => {
      await held;
      await route.continue();
    });
    await page.getByLabel("Add photos & clips").setInputFiles({ name: "pink.png", mimeType: "image/png", buffer: makePng() });
    await expect(why(page)).toContainText("still uploading");
    await expect(checkoutButton(page)).toBeDisabled();
    release();
    await expect(page.locator(".photo")).toHaveCount(1);
    await expect(why(page)).toHaveCount(0);
    await expect(checkoutButton(page)).toBeEnabled();
  });

  test("a card whose edit time ran out while it was open: it says it cannot be changed", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const card = await createCard(page.request, baseURL, specFor("Sam"));
    await openDesign(page, `/design?card=${card.id}`);
    await expect(checkoutButton(page)).toBeEnabled();
    seed("pay", card.id, 8); // paid 8 days ago: the 7 days are over
    await nameField(page).fill("Mia");
    await expect(page.locator(".save-status")).toContainText("final");
    await expect(checkoutButton(page)).toBeDisabled();
    await expect(why(page)).toContainText("can't be changed any more");
  });
});

test("before the page has loaded, the grey button says the card is getting ready", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/design");
  await expect(checkoutButton(page)).toBeDisabled();
  await expect(why(page)).toContainText("Getting your card ready");
  await context.close();
});
