// A paid card whose stored content cannot be read: the owner is told, nothing is offered for it, and the recipient gets a plain page.
import { api, createCard, expect, freshContext, seed, signUpViaApi, specFor, test } from "./accounts";

test("My Cards says there is a problem, with no status and no send buttons, and the other cards stay as they are", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const bad = await createCard(page.request, baseURL, specFor("Mia"));
  seed("pay", bad.id);
  seed("corrupt", bad.id);
  const good = await createCard(page.request, baseURL, specFor("Leo"));
  seed("pay", good.id);

  await page.goto("/dashboard");
  const rows = page.locator(".card-row");
  await expect(rows).toHaveCount(2);
  const broken = page.locator(".card-row[data-problem]");
  await expect(broken).toHaveCount(1);
  await expect(broken).toContainText("There is a problem with this card");
  await expect(broken.locator(".card-state")).toHaveCount(0); // not Sent, not Opened, not Draft
  await expect(broken.getByRole("button")).toHaveCount(0); // no Copy link, Share or Email it
  await expect(broken.getByRole("link", { name: /See the card|Edit/ })).toHaveCount(0);
  await expect(broken.getByText("Payment")).toBeVisible(); // what they paid stays visible

  const fine = page.locator(".card-row:not([data-problem])");
  await expect(fine).toContainText("Leo");
  await expect(fine).toContainText("Sent");
  await expect(fine.getByRole("button", { name: /Copy link/ })).toBeVisible();
  expect((await api(page.request, baseURL).get(good.id)).status()).toBe(200);
});

test("the recipient of a card that cannot be read sees a friendly page with a 5xx status", async ({ page, browser, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  const bad = await createCard(page.request, baseURL, specFor("Mia"));
  seed("pay", bad.id);
  seed("corrupt", bad.id);
  const { slug } = bad;

  const recipient = await freshContext(browser, baseURL);
  const view = await recipient.newPage();
  const res = await view.goto(`/c/${slug}`);
  expect(res!.status()).toBe(500);
  await expect(view.getByText("This card can't be opened right now.")).toBeVisible();
  await expect(view.getByText("Please tell the person who sent it to you.")).toBeVisible();
  await expect(view.locator("body")).not.toContainText(/error|stack|undefined|ZodError/i);
  expect(await view.title()).toBe("This card can't be opened");
  expect(res!.headers()["cache-control"]).toContain("no-store");
  await recipient.close();
});
