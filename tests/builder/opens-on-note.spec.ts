// "Opens on" only changes the lock screen's words, and the note under it must say so plainly (tests/e2e/opens-on.spec.ts proves what the engine does).
import { expect, test } from "./helpers";
import { openDesign } from "./helpers";

const note = (page: import("@playwright/test").Page) => page.locator("#opens-on-note");

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("with no password the note says the day is not shown and the card opens right away", async ({ page }) => {
  await openDesign(page);
  await expect(note(page)).toContainText("Needs a password");
  await expect(note(page)).toContainText("does not keep the card shut");
  await page.getByLabel("Opens on (optional)").fill("2027-03-14");
  await expect(note(page)).toContainText("This day is not shown");
  await expect(note(page)).toContainText("only shows with a password");
  await expect(note(page)).toContainText("opens right away");
  await expect(note(page)).not.toContainText("Only changes");
});

test("with a password the note says anyone with the password can open the card before the day", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await expect(note(page)).toContainText("Pick a day to show on the lock screen");
  await page.getByLabel("Opens on (optional)").fill("2027-03-14");
  await expect(note(page)).toContainText("The lock screen shows this day.");
  await expect(note(page)).toContainText("It does not keep the card shut");
  await expect(note(page)).toContainText("anyone with the password can open it before then");
});

test("the note changes back when the password is removed", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await page.getByLabel("Opens on (optional)").fill("2027-03-14");
  await page.getByRole("button", { name: "Remove password" }).click();
  await expect(note(page)).toContainText("This day is not shown");
});

test("the date box is described by its note, for a screen reader", async ({ page }) => {
  await openDesign(page);
  await page.getByLabel("Password (optional)").fill("coconut");
  await expect(page.getByLabel("Opens on (optional)")).toHaveAccessibleDescription(/anyone with the password can open it before then/);
});
