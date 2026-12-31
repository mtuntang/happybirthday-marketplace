// A blank card must not go straight to payment: the first tap asks, "Pay anyway" is never refused.
import type { Page } from "@playwright/test";
import { expect, signUpViaApi, test } from "./accounts";
import { openDesign } from "./helpers";

const checkoutButton = (page: Page) => page.getByRole("button", { name: "Continue to checkout" });
const ask = (page: Page) => page.locator(".checkout-ask");
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.id);

/** Count what reaches the server: a question must not save a card or start a payment. */
function watchServer(page: Page) {
  const seen = { cards: 0, checkouts: 0 };
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/cards")) seen.cards++;
    if (r.method() === "POST" && r.url().endsWith("/api/checkout")) seen.checkouts++;
  });
  return seen;
}

for (const [label, viewport] of [["a phone", { width: 390, height: 844 }], ["a small phone", { width: 320, height: 568 }], ["a desktop", { width: 1280, height: 800 }]] as const) {
  test.describe(label, () => {
    test.use({ viewport, isMobile: viewport.width < 700, hasTouch: viewport.width < 700 });

    test("a card nobody touched: the first tap asks and names what is missing, with two 44 px buttons", async ({ page, baseURL }) => {
      await signUpViaApi(page.request, baseURL, "Sam");
      await openDesign(page);
      const seen = watchServer(page);
      await checkoutButton(page).click();
      await expect(ask(page)).toContainText("Your card has no name and no wish yet. The letter is still the sample one. Add them now?");
      await page.waitForTimeout(1000);
      expect(page.url()).toContain("/design");
      expect(seen).toEqual({ cards: 0, checkouts: 0 });
      for (const name of ["Add it", "Pay anyway"]) expect((await ask(page).getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const box = await ask(page).boundingBox(); // the question is on screen, not below the fold
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
      // One pink button on the screen: the checkout button. The two answers are plain.
      await expect(ask(page).locator(".btn-pink")).toHaveCount(0);
    });
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("Pay anyway goes to payment with the blank card", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await checkoutButton(page).click();
    await ask(page).getByRole("button", { name: "Pay anyway" }).click();
    await page.waitForURL(/\/pay\/cs_test_/);
  });

  test("Add it goes to the first missing box, and the question goes away", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await checkoutButton(page).click();
    await ask(page).getByRole("button", { name: "Add it" }).click();
    expect(await focusedId(page)).toBe("name");
    await expect(ask(page)).toHaveCount(0);
    await field(page, "Name").fill("Mia");
    await checkoutButton(page).click();
    await expect(ask(page)).toContainText("Your card has no wish yet.");
    await expect(ask(page)).not.toContainText("no name");
    await ask(page).getByRole("button", { name: "Add it" }).click();
    expect(await focusedId(page)).toBe("body");
  });

  test("a second tap while the question shows does not pay", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    const seen = watchServer(page);
    await checkoutButton(page).dblclick();
    await page.waitForTimeout(1000);
    await expect(ask(page)).toBeVisible();
    expect(seen.checkouts).toBe(0);
    expect(page.url()).toContain("/design");
  });

  test("a card with a name, a wish and its own letter pays on the first tap", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await field(page, "Name").fill("Mia");
    await field(page, "Wish").fill("Cake, naps and zoomies.");
    await field(page, "Paragraph 1").fill("You make every day better.");
    await checkoutButton(page).click();
    await page.waitForURL(/\/pay\/cs_test_/);
  });

  test("the first words, the sender and the age may stay empty", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await field(page, "Name").fill("Mia");
    await field(page, "Wish").fill("Cake");
    await field(page, "Paragraph 1").fill("Thank you");
    await expect(field(page, "First words")).toHaveValue("");
    await expect(field(page, "From")).toHaveValue("");
    await checkoutButton(page).click();
    await page.waitForURL(/\/pay\/cs_test_/);
  });

  test("after Pay anyway fails, the next tap tries again without asking", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    await openDesign(page);
    await page.route("**/api/checkout", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "payments_unavailable" }) }));
    const seen = watchServer(page);
    await checkoutButton(page).click();
    await ask(page).getByRole("button", { name: "Pay anyway" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Payments are not available" })).toBeVisible();
    await checkoutButton(page).click();
    await expect.poll(() => seen.checkouts).toBe(2);
    await expect(ask(page)).toHaveCount(0);
  });

  test("signed out, the first tap asks too, before it sends the buyer to sign in", async ({ page }) => {
    await openDesign(page);
    await checkoutButton(page).click();
    await expect(ask(page)).toBeVisible();
    expect(page.url()).toContain("/design");
    await ask(page).getByRole("button", { name: "Pay anyway" }).click();
    await expect(page).toHaveURL(/\/sign-(in|up)/); // where a signed-out buyer is sent
  });
});
