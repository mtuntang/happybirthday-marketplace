// The "First words" field: the pet says it as the party starts. It saves with the card, survives a reload,
// shows in the preview once the sender presses Start, and a card saved before the field existed opens unchanged.
import { api, createCard, expect, nextAutosave, seed, signUpViaApi, specFor, test } from "./accounts";
import { openDesign, preview, readEngine } from "./helpers";

const LINE = "Remember the lake? Best day ev"; // 30 characters
const field = (page: import("@playwright/test").Page) => page.getByLabel("First words", { exact: true });
const stored = async (page: import("@playwright/test").Page, baseURL: string | undefined, id: string) => (await api(page.request, baseURL).get(id).then((r) => r.json())).spec.message;

test("the line saves with the card, survives a reload, and the pet says it in the preview", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Maya"));
  await openDesign(page, `/design?card=${card.id}`);
  await expect(field(page)).toHaveValue("");

  const saved = nextAutosave(page, card.id);
  await field(page).fill(LINE);
  await expect(page.getByText("30/30")).toBeVisible();
  await saved();
  expect((await stored(page, baseURL, card.id)).line).toBe(LINE);

  // the preview reloads per edit and waits on its title screen, like for the party itself: Start, then the pet speaks
  await expect.poll(() => readEngine(page, () => (window as any).HB?.spec?.message?.line, undefined)).toBe(LINE);
  await preview(page).locator("#btn-start").click();
  await expect.poll(() => readEngine(page, () => (window as any).HB.game.debug.hero.bubble, undefined)).toBe(LINE);

  await page.reload();
  await expect(field(page)).toHaveValue(LINE);
});

test("a line the font cannot draw or that is too long shows an error, like the name", async ({ page }) => {
  await openDesign(page);
  await field(page).fill("Zoë~");
  await expect(page.locator("#line-error")).toHaveText('The pixel font cannot draw "~"');
  await field(page).fill("A".repeat(31));
  await expect(page.locator("#line-error")).toHaveText("At most 30 characters");
  await expect(page.getByText("31/30")).toBeVisible();
});

test("a card saved before the field existed opens as it was and is not saved again", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Old"));
  expect(JSON.parse(seed("legacy", card.id)).message).toEqual({ body: "Cake, naps and zoomies.", from: "Alex" }); // the row has no `line`
  const puts: string[] = [];
  page.on("request", (r) => r.method() === "PUT" && puts.push(r.url()));
  await openDesign(page, `/design?card=${card.id}`);
  await expect(field(page)).toHaveValue("");
  await expect(page.locator(".save-status")).toHaveText("Saved to your account");
  await page.waitForTimeout(1600); // longer than the autosave pause
  expect(puts).toEqual([]);
});
