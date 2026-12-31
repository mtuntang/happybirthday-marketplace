// A starter letter is still the sample: the first tap on checkout asks, whichever occasion the card is for.
import { expect, signUpViaApi, test } from "./accounts";
import { openDesign } from "./helpers";

test("a Christmas card with its starter letter still asks about the letter", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Sam");
  await openDesign(page);
  await page.getByRole("group", { name: "Occasion", exact: true }).locator("label.pack", { hasText: "Christmas" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Mia");
  await page.getByLabel("Wish", { exact: true }).fill("Warm wishes.");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect(page.locator(".checkout-ask")).toContainText("The letter is still the sample one.");

  await page.locator(".checkout-ask").getByRole("button", { name: "Add it" }).click();
  await page.getByLabel("Paragraph 1").fill("Thank you for the soup.");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await page.waitForURL(/\/pay\/cs_test_/); // nothing was left to ask, so it went to payment
});
