// A signed-out buyer who taps "Continue to checkout" lands on sign-up that says why, and payment carries on by itself, once.
import type { Page, Request } from "@playwright/test";
import { PASSWORD, expect, freshContext, signUpViaApi, test, uniqueEmail } from "./accounts";
import { openDesign } from "./helpers";
import { fakeSession, fakeSessionsFor, sessionIdFromUrl } from "./stripe";

const checkoutButton = (page: Page) => page.getByRole("button", { name: "Continue to checkout" });

/** A card that is the buyer's own, so nothing about it makes checkout stop and ask. */
async function fillCard(page: Page, name: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Wish", { exact: true }).fill("Cake, naps and zoomies.");
  await page.getByLabel("Paragraph 1", { exact: true }).fill("You make every day better.");
}

async function fillSignUp(page: Page, name: string, email = uniqueEmail()) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  return email;
}

/** The sessions made so far for the card behind a pay page. */
async function sessionsOfPayPage(page: Page) {
  const { params } = await fakeSession(page.request, sessionIdFromUrl(page.url()));
  return { cardId: params.metadata.cardId as string, sessions: await fakeSessionsFor(page.request, params.metadata.cardId) };
}

/** Counts the payments the builder starts. */
function countCheckouts(page: Page) {
  const seen = { n: 0 };
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/checkout")) seen.n++;
  });
  return seen;
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("tapping checkout signed out lands on sign-up, says why, and keeps a clear link to sign in", async ({ page }) => {
    await openDesign(page);
    await fillCard(page, "Mia");
    await checkoutButton(page).click();
    await expect(page).toHaveURL(/\/sign-up\?next=%2Fdesign%3Fpay%3D1$/);
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.locator(".auth-why")).toContainText("Your card is saved.");
    await expect(page.locator(".auth-why")).toContainText("edit it later");
    await expect(page.locator(".auth-why")).toContainText("My Cards");
    const signIn = page.getByRole("link", { name: "Sign in", exact: true }).last();
    expect((await signIn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.getByRole("button", { name: "Create account" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(signIn).toHaveAttribute("href", "/sign-in?next=%2Fdesign%3Fpay%3D1");
  });

  test("after sign-up the builder carries on to payment by itself, once, with the card the buyer made", async ({ page }) => {
    await openDesign(page);
    await fillCard(page, "Mia");
    await checkoutButton(page).click();
    await page.waitForURL(/\/sign-up/);
    await fillSignUp(page, "Mia");
    await page.waitForURL(/\/pay\/cs_test_/);
    await expect(page.locator("#product")).toHaveText("Pixel card for Mia");
    expect((await sessionsOfPayPage(page)).sessions).toHaveLength(1);
  });

  test("Back from the pay page, and Back again to the sign-up page, start no second payment", async ({ page }) => {
    await openDesign(page);
    await fillCard(page, "Mia");
    await checkoutButton(page).click();
    await page.waitForURL(/\/sign-up/);
    await fillSignUp(page, "Mia");
    await page.waitForURL(/\/pay\/cs_test_/);
    const { cardId } = await sessionsOfPayPage(page);

    await page.goBack();
    await expect(page).toHaveURL(/\/design/);
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Mia");
    await page.waitForTimeout(1500);
    expect(await fakeSessionsFor(page.request, cardId)).toHaveLength(1);
    expect(page.url()).toContain("/design");

    await page.goBack(); // the sign-up page: a signed-in buyer is sent on to the builder with the pay mark
    await expect(page.getByRole("heading", { name: "Design your card" })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(await fakeSessionsFor(page.request, cardId)).toHaveLength(1);
    expect(page.url()).not.toContain("pay=1");
  });

  test("a reload after it carried on starts no second payment", async ({ page }) => {
    await page.route("**/pay/cs_test_*", (route) => route.fulfill({ status: 204 })); // an empty answer: the browser stays on the builder
    const seen = countCheckouts(page);
    const isPay = (r: Request) => r.url().includes("/pay/cs_test_");
    const answered = Promise.race([page.waitForEvent("requestfailed", isPay), page.waitForEvent("requestfinished", isPay)]);
    await openDesign(page);
    await fillCard(page, "Mia");
    await checkoutButton(page).click();
    await page.waitForURL(/\/sign-up/);
    await fillSignUp(page, "Mia");
    await expect.poll(() => seen.n).toBe(1);
    await expect(page).toHaveURL(/\/design\?card=[0-9a-f-]+$/); // no pay mark left in the address
    await answered; // a reload while the browser is still on its way to the pay page is cut off
    await page.reload();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Mia");
    await page.waitForTimeout(1500);
    expect(seen.n).toBe(1);
  });

  test("a buyer with an account follows the link to sign in, is told why, and pays", async ({ page, browser, baseURL }) => {
    const other = await freshContext(browser, baseURL);
    const { email } = await signUpViaApi(other.request, baseURL, "Leo");
    await other.close();

    await openDesign(page);
    await fillCard(page, "Leo");
    await checkoutButton(page).click();
    await page.waitForURL(/\/sign-up/);
    await page.getByRole("link", { name: "Sign in", exact: true }).last().click();
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fdesign%3Fpay%3D1$/);
    await expect(page.locator(".auth-why")).toContainText("Your card is saved.");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/pay\/cs_test_/);
    await expect(page.locator("#product")).toHaveText("Pixel card for Leo");
    expect((await sessionsOfPayPage(page)).sessions).toHaveLength(1);
  });

  test("the address alone starts nothing: ?pay=1 without the marker, and a marker without ?pay=1", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const seen = countCheckouts(page);
    await page.goto("/design?pay=1");
    await expect(page.getByRole("heading", { name: "Design your card" })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(seen.n).toBe(0);
    expect(page.url()).not.toContain("pay=1");

    await page.evaluate(() => sessionStorage.setItem("hbm:pay-after-sign-in:v1", String(Date.now())));
    await page.goto("/design");
    await page.waitForTimeout(1500);
    expect(seen.n).toBe(0);
  });

  test("a marker that is 31 minutes old starts nothing", async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Sam");
    const seen = countCheckouts(page);
    await page.goto("/design");
    await page.evaluate(() => sessionStorage.setItem("hbm:pay-after-sign-in:v1", String(Date.now() - 31 * 60 * 1000)));
    await page.goto("/design?pay=1");
    await page.waitForTimeout(1500);
    expect(seen.n).toBe(0);
  });

  test("next never leaves the site: another address sends a new account to My Cards, and shows no pay words", async ({ page, baseURL }) => {
    for (const outside of ["//evil.example/design?pay=1", "https://evil.example/design?pay=1"]) {
      await page.goto(`/sign-up?next=${encodeURIComponent(outside)}`);
      await expect(page.locator(".auth-why")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", "/sign-in");
      await fillSignUp(page, "Sam");
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
      await page.context().clearCookies();
    }
  });
});
