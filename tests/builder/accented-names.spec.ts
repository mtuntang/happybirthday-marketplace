// A name with accents (José, Zoë, Łukasz): the builder takes it, the card saves it composed, and the engine knows it can draw it.
import { api, createCard, expect, nextAutosave, signUpViaApi, specFor, test } from "./accounts";
import { openDesign, preview, readEngine } from "./helpers";

const nameField = (page: import("@playwright/test").Page) => page.getByLabel("Name", { exact: true });

test("a card for José saves and the preview shows the name", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  await openDesign(page, `/design?card=${card.id}`);

  const saved = nextAutosave(page, card.id);
  await nameField(page).fill("José");
  await expect(page.getByText("The pixel font cannot draw")).toHaveCount(0);
  await expect(nameField(page)).not.toHaveAttribute("aria-invalid", "true");
  await saved();
  expect((await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name).toBe("José");

  await expect(preview(page).locator("#greeting")).toContainText("José");
  await expect(preview(page).locator("#start-name")).toContainText("José");
  // the engine can draw it, so the flyby banner would carry it (an unsupported name is dropped)
  await expect.poll(() => readEngine(page, () => (window as any).HB.font.supports((window as any).HB.spec.recipient.name), undefined)).toBe(true);
});

test("a name typed as a letter and a combining accent is saved as one letter", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  await openDesign(page, `/design?card=${card.id}`);

  const saved = nextAutosave(page, card.id);
  await nameField(page).fill("Zoe\u0308 Lukasz\u0301");
  await expect(page.getByText("The pixel font cannot draw")).toHaveCount(0);
  await saved();
  const name = (await api(page.request, baseURL).get(card.id).then((r) => r.json())).spec.recipient.name;
  expect(name).toBe("Zoë Lukasz\u0301".normalize("NFC"));
  expect([...name]).toHaveLength(10);
});

test("the error still names a letter the font has no shape for", async ({ page }) => {
  await openDesign(page);
  await nameField(page).fill("José Ω");
  await expect(page.locator("#name-error")).toHaveText('The pixel font cannot draw "Ω"'); // the checkout button repeats it, so look in the box's own line
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
});
