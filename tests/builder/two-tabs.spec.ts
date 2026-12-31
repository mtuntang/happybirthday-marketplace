// Two tabs of one card: the second to save must not overwrite the first, and must say so.
import type { Page } from "@playwright/test";
import { isOutside, openDesign } from "./helpers";
import { api, bodyOf, createCard, expect, freshContext, nextAutosave, seed, signUpViaApi, specFor, test } from "./accounts";
import { fakeSessionsFor } from "./stripe";

const nameField = (page: Page) => page.getByLabel("Name", { exact: true });
const continueButton = (page: Page) => page.getByRole("button", { name: "Continue to checkout" });
const storedName = (page: Page, baseURL: string | undefined, id: string) => api(page.request, baseURL).get(id).then((r) => r.json()).then((c) => c.spec.recipient.name);

/** The same card open in two tabs of one browser, as a buyer who forgot one of them has it. */
async function twoTabs(page: Page, baseURL: string | undefined) {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Mia"));
  await openDesign(page, `/design?card=${card.id}`);
  const other = await page.context().newPage();
  await other.route(isOutside, (route) => route.abort());
  await openDesign(other, `/design?card=${card.id}`);
  return { card, other };
}

test("the second tab to save does not overwrite the first, and says the card was changed", async ({ page, baseURL }) => {
  const { card, other } = await twoTabs(page, baseURL);
  const puts: number[] = [];
  other.on("request", (r) => r.method() === "PUT" && puts.push(1));

  const first = nextAutosave(page, card.id);
  await nameField(page).fill("Leo");
  await first();

  await nameField(other).fill("Sam");
  await expect(other.locator(".save-status")).toContainText("changed in another tab");
  await expect(other.locator(".save-status")).not.toContainText("Saved");
  expect(await storedName(page, baseURL, card.id)).toBe("Leo"); // the first tab's card survived
  await expect(nameField(other)).toHaveValue("Sam"); // and the text stays on screen

  // It stops saving: another edit sends nothing.
  const sent = puts.length;
  await nameField(other).fill("Sam!");
  await other.waitForTimeout(1600);
  expect(puts.length).toBe(sent);
  expect(await storedName(page, baseURL, card.id)).toBe("Leo");

  // The button loads the newest version, and saving works again from there.
  await other.getByRole("button", { name: "Load the newest version" }).click();
  await expect(nameField(other)).toHaveValue("Leo");
  const again = nextAutosave(other, card.id);
  await nameField(other).fill("Leo B");
  await again();
  expect(await storedName(page, baseURL, card.id)).toBe("Leo B");
});

test("checkout from the losing tab does not charge for the other version", async ({ page, baseURL }) => {
  const { card, other } = await twoTabs(page, baseURL);
  const first = nextAutosave(page, card.id);
  await nameField(page).fill("Leo");
  await first();

  await nameField(other).fill("Sam");
  await continueButton(other).click(); // before or after its own autosave: either way the server refuses
  await expect(other.locator(".save-status")).toContainText("changed in another tab");
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]);
  expect(other.url()).toContain("/design");
});

test("checkout from a tab that was not edited either does not charge for the other version", async ({ page, baseURL }) => {
  const { card, other } = await twoTabs(page, baseURL);
  const first = nextAutosave(page, card.id);
  await nameField(page).fill("Leo");
  await first();

  await continueButton(other).click(); // this tab shows Mia, the server holds Leo
  await expect(other.locator(".save-status")).toContainText("changed in another tab");
  expect(await fakeSessionsFor(page.request, card.id)).toEqual([]);
});

test("a payment and a recipient opening the card do not count as a change from another tab", async ({ page, browser, baseURL }) => {
  const { card, other } = await twoTabs(page, baseURL);
  seed("pay", card.id, 0);
  const { slug } = await api(page.request, baseURL).get(card.id).then((r) => r.json());
  const viewer = await freshContext(browser, baseURL);
  const view = await viewer.newPage();
  await view.goto(`/c/${slug}`);
  await view.request.post("/api/opened", { headers: { origin: new URL(baseURL!).origin, "content-type": "application/json" }, data: JSON.stringify({ slug }) });
  await viewer.close();

  const saved = nextAutosave(other, card.id);
  await nameField(other).fill("Mia B");
  await saved();
  await expect(other.locator(".save-status")).toHaveText("Saved to your account");
  expect(await storedName(page, baseURL, card.id)).toBe("Mia B");
});

test("the API refuses an old revision with 409 changed_elsewhere, and accepts a retry of a save that landed", async ({ request, baseURL }) => {
  await signUpViaApi(request, baseURL);
  const card = await createCard(request, baseURL, specFor("Mia"));
  const { rev: first } = await api(request, baseURL).get(card.id).then((r) => r.json());
  const put = (name: string, rev: string | null) => api(request, baseURL).put(card.id, specFor(name), rev ? { "x-base-rev": rev } : {}).then(bodyOf);

  const leo = await put("Leo", first);
  expect(leo.status).toBe(200);
  expect(leo.body.rev).toEqual(expect.any(String));
  expect(await put("Leo", first)).toMatchObject({ status: 200 }); // a retry: the answer was lost, the save had landed
  expect(await put("Sam", first)).toMatchObject({ status: 409, body: { error: "changed_elsewhere" } });
  expect((await api(request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("Leo");
  expect(await put("Sam", leo.body.rev)).toMatchObject({ status: 200 });
});
