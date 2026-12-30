import { signUpViaApi } from "./accounts";
import { expect, test } from "./helpers";

const draft = (page: import("@playwright/test").Page) => page.evaluate(() => localStorage.getItem("hbm:draft:v1"));

test("signing out asks about an unsaved card, then removes it from the browser", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.goto("/design");
  await page.locator("#name").fill("Sam");
  await expect.poll(() => draft(page)).toContain("Sam");
  const signOut = page.getByRole("button", { name: "Sign out" });

  page.once("dialog", (d) => {
    expect(d.message()).toContain("Your card for Sam is not saved");
    void d.dismiss();
  });
  await signOut.click();
  await expect(signOut).toBeEnabled();
  expect(await draft(page), "Cancel keeps the card").toContain("Sam");
  await expect(page).toHaveURL(/\/design/);

  page.once("dialog", (d) => void d.accept());
  await signOut.click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(await draft(page)).toBeNull();
  await page.goto("/design");
  await expect(page.locator("#name")).toHaveValue("");
});

test("with no unsaved card, signing out asks nothing", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  await page.goto("/dashboard");
  page.on("dialog", (d) => {
    throw new Error(`asked: ${d.message()}`);
  });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
});
