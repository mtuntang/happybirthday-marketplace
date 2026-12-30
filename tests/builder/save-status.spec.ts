// The save status never says Saved while the latest change is not saved, and its badge stays in sight while the buyer types.
import type { Page } from "@playwright/test";
import { openDesign } from "./helpers";
import { api, createCard, expect, nextAutosave, signUpViaApi, specFor, test } from "./accounts";
import { isOutside } from "./helpers";

const nameField = (page: Page) => page.getByLabel("Name", { exact: true });
const status = (page: Page) => page.locator(".save-status");
const storedName = (page: Page, baseURL: string | undefined, id: string) => api(page.request, baseURL).get(id).then((r) => r.json()).then((c) => c.spec.recipient.name);

async function savedCard(page: Page, baseURL: string | undefined, name = "Mia") {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor(name));
  await openDesign(page, `/design?card=${card.id}`);
  await expect(status(page)).toHaveText("Saved to your account");
  return card;
}

test("a name the font cannot draw, after a save, says the latest change is not saved and why", async ({ page, baseURL }) => {
  const card = await savedCard(page, baseURL);
  const sent = nextAutosave(page, card.id);
  await nameField(page).press("End");
  await nameField(page).pressSequentially("x");
  await sent();
  await expect(status(page)).toHaveText("Saved to your account");

  await nameField(page).pressSequentially("~"); // the pixel font cannot draw it
  await expect(status(page)).toContainText("Latest change not saved");
  await expect(status(page)).toContainText('Name: The pixel font cannot draw "~"');
  await page.waitForTimeout(1500); // longer than the autosave pause: it must not turn into Saved
  await expect(status(page)).not.toContainText("Saved");
  expect(await storedName(page, baseURL, card.id)).toBe("Miax");

  await nameField(page).press("Backspace"); // back to what the server holds
  await expect(status(page)).toHaveText("Saved to your account");
  expect(await storedName(page, baseURL, card.id)).toBe("Miax");
});

test("the first error from the top of the form is the one named", async ({ page, baseURL }) => {
  await savedCard(page, baseURL);
  await page.getByLabel("Wish").fill("w".repeat(241));
  await expect(status(page)).toContainText("Wish: At most 240 characters");
  await nameField(page).fill("~");
  await expect(status(page)).toContainText("Name:");
});

const badge = (page: Page) => page.locator(".save-badge");
type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) => a.y >= b.y + b.height || b.y >= a.y + a.height || a.x >= b.x + b.width || b.x >= a.x + a.width;

for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
  test.describe(`a window ${viewport.width} wide`, () => {
    test.use({ viewport });

    test("the badge says Saving, Saved and Not saved in sight of the box, and covers nothing", async ({ page, baseURL }) => {
      const card = await savedCard(page, baseURL);
      const wish = page.getByLabel("Wish");
      const clear = async (words: string) => {
        await expect(badge(page)).toHaveText(words);
        await badge(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        const [mark, field, frame] = await Promise.all([badge(page).boundingBox(), wish.boundingBox(), page.locator(".preview .device").boundingBox()]);
        expect(mark!.x).toBeGreaterThanOrEqual(0);
        expect(mark!.y).toBeGreaterThanOrEqual(0);
        expect(mark!.y + mark!.height).toBeLessThanOrEqual(viewport.height);
        expect(apart(mark!, field!), `${words}: clear of the box`).toBe(true);
        expect(apart(mark!, frame!), `${words}: clear of the card`).toBe(true);
      };
      await wish.click();
      await clear("Saved");
      const sent = nextAutosave(page, card.id);
      await wish.pressSequentially("!");
      await clear("Saving…");
      await sent();
      await clear("Saved");
      await wish.fill("w".repeat(241));
      await clear("Not saved");
    });
  });
}

test("a tap on Not saved goes to the field with the error", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await savedCard(page, baseURL);
  await nameField(page).fill("~");
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await badge(page).click();
  const error = page.locator(".field-error").first();
  await expect(error).toBeInViewport();
  const [text, pinned] = await Promise.all([error.boundingBox(), page.locator(".preview").boundingBox()]);
  expect(apart(text!, pinned!)).toBe(true);
});

test("a draft that is only in this browser has no badge", async ({ page }) => {
  await openDesign(page, "/design");
  await expect(page.locator(".preview .device")).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
});

test("another tab's save is still what the status says, even with an error on screen", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Mia"));
  await openDesign(page, `/design?card=${card.id}`);
  const other = await page.context().newPage();
  await other.route(isOutside, (route) => route.abort());
  await openDesign(other, `/design?card=${card.id}`);

  const first = nextAutosave(page, card.id);
  await nameField(page).fill("Leo");
  await first();

  await nameField(other).fill("Sam");
  await expect(status(other)).toContainText("changed in another tab");
  await nameField(other).fill("~");
  await expect(status(other)).toContainText("changed in another tab");
  await expect(status(other)).not.toContainText("Saved");
});

test("Photos & clips with no photo yet says what to do, and not as an error", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  await openDesign(page, `/design?card=${card.id}`);
  await page.getByRole("radio", { name: "Photos & clips" }).check();
  await expect(page.locator(".save-status")).toHaveText("Add a photo or clip to save your latest changes.");
  await expect(page.locator(".save-status")).toHaveClass(/waiting/);

  await page.getByLabel("Name", { exact: true }).fill("Sam~"); // a real mistake comes first
  await expect(page.locator(".save-status")).toContainText("Latest change not saved. Name:");
  await expect(page.locator(".save-status")).not.toHaveClass(/waiting/);
});
