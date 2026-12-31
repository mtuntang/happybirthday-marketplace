// "Design your card" on the homepage must not undo the occasion, scenery and character of a draft that is already started.
// Only a pick the visitor made on the homepage demo travels. Its untouched defaults do not.
import type { Page } from "@playwright/test";
import { DRAFT_KEY, expect, openDesign, test } from "./helpers";

const group = (page: Page, kind: string) => page.getByRole("group", { name: kind, exact: true });
const pick = (page: Page, kind: string, name: string) => group(page, kind).locator("label.pack", { hasText: name }).click();
const picked = (page: Page, kind: string, name: string) => expect(group(page, kind).getByRole("radio", { name, checked: true })).toBeVisible();

/** A draft the buyer started: Christmas, Snowy night and a cat, kept in this browser. */
async function startDraft(page: Page) {
  await openDesign(page);
  await pick(page, "Occasion", "Christmas");
  await pick(page, "Scenery", "Snowy night");
  await pick(page, "Character", "Cat");
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)).toMatch(/christmas[\s\S]*snowy-night[\s\S]*cat|cat[\s\S]*snowy-night/);
}

test("Design your card on the homepage keeps the picks of a draft already started", async ({ page }) => {
  await startDraft(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Design your card" }).first().click();
  await expect(page).toHaveURL(/\/design$/);
  await picked(page, "Occasion", "Christmas");
  await picked(page, "Scenery", "Snowy night");
  await picked(page, "Character", "Cat");
});

test("Continue with this card keeps them too", async ({ page }) => {
  await startDraft(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page).toHaveURL(/\/design$/);
  await picked(page, "Occasion", "Christmas");
  await picked(page, "Scenery", "Snowy night");
  await picked(page, "Character", "Cat");
});

test("a pick made on the homepage still travels, and the picks it left alone stay as they were", async ({ page }) => {
  await startDraft(page);
  await page.goto("/");
  await pick(page, "Occasion", "Anniversary");
  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page).toHaveURL(/\/design$/);
  await picked(page, "Occasion", "Anniversary");
  await picked(page, "Scenery", "Snowy night");
  await picked(page, "Character", "Cat");
});

test("picking the default again on the homepage is still a pick", async ({ page }) => {
  await startDraft(page);
  await page.goto("/");
  await pick(page, "Occasion", "Anniversary");
  await pick(page, "Occasion", "Birthday");
  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page).toHaveURL(/\/design$/);
  await picked(page, "Occasion", "Birthday");
  await picked(page, "Scenery", "Snowy night");
});

test("a visitor with no draft who touches nothing gets the defaults, and the words they typed", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Their name").fill("Mia");
  await page.getByRole("link", { name: "Continue with this card" }).click();
  await expect(page).toHaveURL(/\/design$/);
  await expect(page.locator("#name")).toHaveValue("Mia");
  await picked(page, "Occasion", "Birthday");
  await picked(page, "Scenery", "Meadow");
  await picked(page, "Character", "Pup");
});
