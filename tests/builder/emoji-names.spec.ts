// Emoji in a card's name, first words and sender, the whole way: the buyer types them in the builder, pays on the fake Stripe, and the
// recipient's page draws them. The server holds the same rule as the page.
import { api, createCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";
import { openDesign, preview, readEngine } from "./helpers";
import { completedEvent, fakePay, fakeSession, sendWebhook, sessionIdFromUrl } from "./stripe";
import type { Page } from "@playwright/test";

const nameField = (page: Page) => page.getByLabel("Name", { exact: true });
const lineField = (page: Page) => page.getByLabel("First words", { exact: true });

test("the builder takes an emoji in the name and the first words, counts it as 3, and the preview draws it", async ({ page }) => {
  await openDesign(page);
  await nameField(page).fill("Sam 😀");
  await expect(page.locator("#name-error")).toHaveText("");
  await expect(page.getByText(/7\/20$/)).toBeVisible(); // 3 letters, a space and an emoji that takes the room of 3
  await expect(page.getByText(/takes the room of 3 letters/)).toBeVisible();
  await expect.poll(() => readEngine(page, () => (window as any).HB.font.supports((window as any).HB.spec.recipient.name), undefined)).toBe(true);
  await expect(preview(page).locator("#start-name")).toContainText("Sam 😀"); // the page's own text keeps the phone's emoji

  await lineField(page).fill("🎉".repeat(10));
  await expect(page.locator("#line-error")).toHaveText("");
  await expect(page.getByText("30/30")).toBeVisible();
  await lineField(page).fill("🎉".repeat(11));
  await expect(page.locator("#line-error")).toHaveText("At most 30 characters, and an emoji counts as 3");
});

test("a name too wide for its emoji says so in plain words, and a letter or an emoji the sheet lacks is named", async ({ page }) => {
  await openDesign(page);
  await nameField(page).fill("😀".repeat(7));
  await expect(page.locator("#name-error")).toHaveText("At most 20 characters, and an emoji counts as 3");
  await nameField(page).fill("😀".repeat(6) + "AB");
  await expect(page.locator("#name-error")).toHaveText("");
  await nameField(page).fill("Leo 🇽🇽");
  await expect(page.locator("#name-error")).toHaveText('The pixel font cannot draw "🇽🇽"');
  await nameField(page).fill("Mia Ω");
  await expect(page.locator("#name-error")).toHaveText('The pixel font cannot draw "Ω"');
});

test("the server checks the same rule as the page", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const post = (name: string, line = "") => api(page.request, baseURL).post({ ...specFor(name), message: { body: "Cake.", from: "Alex 😀", line } });
  expect((await post("Sam 😀")).status()).toBe(201);
  expect((await post("👨‍👩‍👧 Mia", "🎉".repeat(10))).status()).toBe(201);
  expect((await post("😀".repeat(7))).status()).toBe(422);
  expect((await post("Sam", "🎉".repeat(11))).status()).toBe(422);
  expect((await post("Leo 🇽🇽")).status()).toBe(422);
  expect((await post("Mia Ω")).status()).toBe(422);
});

test("type Sam 😀, pay, open the link as the recipient: the name is on the plane's banner and the sheet comes from our own engine files", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await openDesign(page);
  await nameField(page).fill("Sam 😀");
  await lineField(page).fill("Hi Sam 🎉");
  await page.getByLabel("Wish", { exact: true }).fill("Cake, naps and zoomies.");
  await page.getByLabel("From", { exact: true }).fill("Mia 🇨🇦");
  await page.getByLabel("Paragraph 1", { exact: true }).fill("You make every day better.");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await page.waitForURL(/\/pay\/cs_test_/);
  const sessionId = sessionIdFromUrl(page.url());
  const { params } = await fakeSession(page.request, sessionId);
  await fakePay(page.request, sessionId);
  await sendWebhook(page.request, "checkout.session.completed", completedEvent(sessionId));
  const card = await api(page.request, baseURL).get(params.metadata.cardId).then((r) => r.json());
  expect(card.spec.recipient.name).toBe("Sam 😀");

  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  const sheet: string[] = [];
  view.on("request", (r) => { const p = new URL(r.url()).pathname; if (/emoji/.test(p)) sheet.push(p.replace(/^\/engine\/[0-9a-f]{12}\//, "")); });
  expect((await view.goto(`/c/${card.slug}`))!.status()).toBe(200);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  expect(sheet.sort()).toEqual(["emoji/sheet.png", "js/emoji-index.js"]);
  expect(await view.evaluate(() => (window as any).HB.font.supports((window as any).HB.spec.recipient.name))).toBe(true);
  expect(await view.evaluate(() => (window as any).HB.font.supports((window as any).HB.spec.message.from))).toBe(true);
  await view.locator("#btn-start").click();
  await view.evaluate(() => (window as any).HB.game.flyby());
  await expect.poll(() => view.evaluate(() => (window as any).HB.game.debug.jet()?.text ?? "")).toContain("Sam 😀");
  await visitor.close();
});

test("a card with no emoji asks for no sheet", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  seed("pay", card.id);
  const visitor = await freshContext(browser, baseURL);
  const view = await visitor.newPage();
  const sheet: string[] = [];
  view.on("request", (r) => { if (/emoji/.test(new URL(r.url()).pathname)) sheet.push(r.url()); });
  await view.goto(`/c/${card.slug}`);
  await view.waitForFunction(() => Boolean((window as any).HB?.game));
  expect(sheet).toEqual([]);
  await visitor.close();
});
