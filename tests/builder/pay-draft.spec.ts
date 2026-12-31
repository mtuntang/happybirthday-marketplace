// A draft in My Cards can be paid from there: a plain button with the price, through the builder's checkout and its blank-card question.
import type { Page } from "@playwright/test";
import { createCard, expect, seed, signUpViaApi, specFor, test } from "./accounts";
import { fakeSession, fakeSessionsFor, sessionIdFromUrl } from "./stripe";

const SAMPLE_LETTER = "Happy day! I hope it is full of cake, friends and good surprises.";
const blankSpec = () => ({ ...specFor("Sam"), recipient: { name: "", age: null }, message: { body: "", from: "", line: "" }, reward: { kind: "letter", paragraphs: [SAMPLE_LETTER], sign: "with love ♥" } });

const row = (page: Page) => page.locator(".card-row");
const payLink = (page: Page) => row(page).getByRole("link", { name: /^Pay / });

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("a draft that is complete has a plain Pay button with the price, and Edit stays the one pink button", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  await expect(payLink(page)).toHaveText("Pay $7 USD");
  await expect(payLink(page)).not.toHaveClass(/btn-pink/);
  await expect(row(page).locator(".btn-pink")).toHaveCount(1);
  await expect(row(page).locator(".btn-pink")).toHaveText("Edit");
  expect((await payLink(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("the price is the buyer's own: Canada reads $8 CAD", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await createCard(page.request, baseURL, specFor("Sam"));
  await page.context().setExtraHTTPHeaders({ "x-test-country": "CA" }); // the host's country header, as in checkout.spec.ts
  await page.goto("/dashboard");
  await expect(payLink(page)).toHaveText("Pay $8 CAD");
});

test("Pay on a card with a name and a wish goes to the payment page for that card, and starts one payment", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  await payLink(page).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  await expect(page.locator("#product")).toHaveText("Pixel card for Sam");
  expect(await fakeSessionsFor(page.request, card.id)).toHaveLength(1);
  const { params } = await fakeSession(page.request, sessionIdFromUrl(page.url()));
  expect(params.metadata.cardId).toBe(card.id);
});

test("Pay on a blank card asks the same question as the builder's button, and Pay anyway goes on", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, blankSpec());
  await page.goto("/dashboard");
  await payLink(page).click();
  await expect(page).toHaveURL(/\/design\?card=/);
  const ask = page.locator(".checkout-ask");
  await expect(ask).toContainText("Your card has no name and no wish yet. The letter is still the sample one. Add them now?");
  expect(page.url()).not.toContain("checkout=1");
  await page.waitForTimeout(1000);
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]); // asking started no payment
  const box = await ask.boundingBox(); // the question is on screen
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844 + 1);

  await ask.getByRole("button", { name: "Pay anyway" }).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  expect(await fakeSessionsFor(page.request, card.id)).toHaveLength(1);
});

test("Add it on that question goes to the name box", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await createCard(page.request, baseURL, blankSpec());
  await page.goto("/dashboard");
  await payLink(page).click();
  await page.locator(".checkout-ask").getByRole("button", { name: "Add it" }).click();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("name");
});

test("a reload of the builder after Pay asks nothing and starts nothing", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, blankSpec());
  await page.goto("/dashboard");
  await payLink(page).click();
  await expect(page.locator(".checkout-ask")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Design your card" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator(".checkout-ask")).toHaveCount(0);
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]);
});

test("Back from the payment page does not start another one", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto("/dashboard");
  await payLink(page).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  await page.goBack(); // the builder, which sent the buyer on
  await expect(page.getByRole("heading", { name: "Design your card" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await fakeSessionsFor(page.request, card.id)).toHaveLength(1);
  expect(page.url()).not.toContain("checkout=1");
});

test("a draft the app cannot read gets no Pay button", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  seed("corrupt", card.id);
  await page.goto("/dashboard");
  await expect(row(page)).toHaveCount(1);
  await expect(payLink(page)).toHaveCount(0);
});

test("a card that is already paid has no Pay button", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  seed("pay", card.id, 1);
  await page.goto("/dashboard");
  await expect(row(page)).toContainText("Edit until");
  await expect(payLink(page)).toHaveCount(0);
});

test("opening the builder with checkout=1 on a card that is already paid starts nothing", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  seed("pay", card.id, 1);
  await page.goto(`/design?card=${card.id}&checkout=1`);
  await expect(page.getByRole("heading", { name: "Design your card" })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]);
});

for (const [label, viewport] of [["small phone", { width: 320, height: 568 }], ["desktop", { width: 1280, height: 800 }]] as const) {
  test(`on a ${label} the row keeps one pink button and the Pay button is tappable`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport, isMobile: viewport.width < 700, hasTouch: viewport.width < 700, extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 254) + 1}.7` } });
    const page = await context.newPage();
    await signUpViaApi(page.request, baseURL, "Sam");
    await createCard(page.request, baseURL, specFor("Sam"));
    await page.goto("/dashboard");
    await expect(row(page).locator(".btn-pink")).toHaveCount(1);
    if (viewport.width < 700) expect((await payLink(page).boundingBox())!.height).toBeGreaterThanOrEqual(44); // the 44 px rule is for fingers; a desktop button is as tall as the Edit beside it
    await expect(payLink(page)).toBeVisible();
    const box = await row(page).boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1); // nothing runs off the side
    await context.close();
  });
}
