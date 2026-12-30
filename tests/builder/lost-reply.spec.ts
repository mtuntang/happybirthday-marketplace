import { createCard, signUpViaApi, specFor } from "./accounts";
import { expect, test } from "./helpers";

test("a save whose reply got lost does not look like another tab's save", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto(`/design?card=${card.id}`);
  await expect(page.locator("#name")).toHaveValue("Sam");

  // The server stores this save, but the phone loses the connection before the answer arrives.
  let lost = 0;
  await page.route(`**/api/cards/${card.id}`, async (route) => {
    if (route.request().method() !== "PUT" || lost > 0) return route.fallback();
    lost++;
    await route.fetch();
    await route.abort();
  });
  await page.locator("#name").fill("Mia");
  await expect(page.locator(".save-status")).toContainText("Check your connection");
  expect(lost).toBe(1);

  await page.locator("#name").fill("Leo");
  await expect(page.locator(".save-status")).toHaveText(/^Saved/);
  const stored = (await (await page.request.get(`/api/cards/${card.id}`)).json()) as { spec: { recipient: { name: string } } };
  expect(stored.spec.recipient.name).toBe("Leo");
});

test("an edit undone after a lost reply is undone on the server too", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await page.goto(`/design?card=${card.id}`);
  let lost = 0;
  await page.route(`**/api/cards/${card.id}`, async (route) => {
    if (route.request().method() !== "PUT" || lost > 0) return route.fallback();
    lost++;
    await route.fetch();
    await route.abort();
  });
  await page.locator("#name").fill("Mia");
  await expect(page.locator(".save-status")).toContainText("Check your connection");
  await page.locator("#name").fill("Sam");
  const stored = async () => ((await (await page.request.get(`/api/cards/${card.id}`)).json()) as { spec: { recipient: { name: string } } }).spec.recipient.name;
  await expect.poll(stored).toBe("Sam");
});
