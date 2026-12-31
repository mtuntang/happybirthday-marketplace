// The countdown date only changes the lock screen (tests/e2e/opens-on.spec.ts proves what the engine does), so the builder offers it with a password only.
import { expect, openDesign, test } from "./helpers";

const date = (page: import("@playwright/test").Page) => page.getByLabel("Countdown date (optional)");

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("with no password there is no countdown date, because no lock screen would show it", async ({ page }) => {
  await openDesign(page);
  await expect(page.getByLabel("Password (optional)")).toBeVisible();
  await expect(page.locator("#opens-on")).toHaveCount(0);
});

test("with a password the date says what it is for, and that the password opens the card early", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await expect(date(page)).toHaveAccessibleDescription("The lock screen counts down to this date, to build excitement for the big day. The password still opens the card early.");
});

test("a date comes back when a password is removed and set again", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await date(page).fill("2027-03-14");
  await page.getByRole("button", { name: "Remove password" }).click();
  await expect(page.locator("#opens-on")).toHaveCount(0);
  await page.getByLabel("Password (optional)").fill("banana");
  await expect(date(page)).toHaveValue("2027-03-14");
});
