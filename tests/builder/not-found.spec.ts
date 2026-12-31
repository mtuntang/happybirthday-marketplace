import { expect, test } from "./helpers";

for (const path of ["/no-such-page", "/checkout/nothing/here"])
  test(`${path} says what to do next`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We can't find that page" })).toBeVisible();
    for (const name of ["Go to My Cards", "Go to the homepage"]) expect((await page.getByRole("link", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole("link", { name: "Go to the homepage" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
