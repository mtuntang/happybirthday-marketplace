// Names with accents on the card: the font draws the mark above (or the hook below) the capital without moving a plain letter,
// the flyby banner and the opening line's bubble grow to hold it, and the card carries the name.
import { expect, test, type Page } from "@playwright/test";
import demo from "../../apps/web/public/play/fixtures/demo.json" with { type: "json" };
import { debug, openCard } from "./card";
import { advance } from "./determinism";

async function openWith(page: Page, name: string, line = "") {
  await page.route("**/play/fixtures/inline.json", (route) =>
    route.fulfill({ json: { ...demo, recipient: { ...demo.recipient, name }, message: { ...demo.message, line } } }),
  );
  await openCard(page, "fixtures/inline.json");
}

/**
 * Draw `str` with the engine's own font at `y` = 10 on a blank canvas and return the rows (relative to y) and columns
 * that hold ink, in world pixels at `scale`.
 */
const ink = (page: Page, str: string, scale = 1) =>
  page.evaluate(([s, sc]) => {
    const c = document.createElement("canvas");
    c.width = 200; c.height = 60;
    const ctx = c.getContext("2d")!;
    (window as any).HB.font.text(ctx, s, 4, 20, { color: "W", outline: null, scale: sc });
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const rows = new Set<number>(), cols = new Set<number>();
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3]) { rows.add(y - 20); cols.add(x - 4); }
    return { rows: [...rows].sort((a, b) => a - b), cols: [...cols].sort((a, b) => a - b) };
  }, [str, scale] as const);

test("a plain name is drawn exactly where it was: capitals on rows 0-4 and nothing above or below", async ({ page }) => {
  await openWith(page, "Sam");
  expect((await ink(page, "JOSE")).rows).toEqual([0, 1, 2, 3, 4]);
  expect((await ink(page, "jose", 2)).rows).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("an accent is drawn above the capitals with a clear row between, and a hook under the foot", async ({ page }) => {
  await openWith(page, "Sam");
  // É: 2 rows of mark at -3 and -2, row -1 clear, the E on 0-4
  const accent = await ink(page, "É");
  expect(accent.rows).toEqual([-3, -2, 0, 1, 2, 3, 4]);
  // the letters of JOSÉ keep the columns they have in JOSE
  expect((await ink(page, "JOSÉ")).cols).toEqual((await ink(page, "JOSE")).cols);
  // at scale 2 the same shape, doubled
  expect((await ink(page, "É", 2)).rows).toEqual([-6, -5, -4, -3, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // Ç: the cedilla is row 5, under the C
  expect((await ink(page, "Ç")).rows).toEqual([0, 1, 2, 3, 4, 5]);
  // Ł, Ø, Æ, ß are shapes of their own: 5 rows, nothing above or below
  for (const own of ["Ł", "Ø", "Æ", "ß", "Đ", "Þ"]) expect((await ink(page, own)).rows, own).toEqual([0, 1, 2, 3, 4]);
});

test("lowercase and decomposed input draw the same pixels as the composed capital", async ({ page }) => {
  await openWith(page, "Sam");
  const want = await ink(page, "JOSÉ");
  expect(await ink(page, "josé")).toEqual(want);
  expect(await ink(page, "Jose\u0301")).toEqual(want);
});

test("ß keeps its own shape and ı is an I, the way the font folds them on purpose", async ({ page }) => {
  await openWith(page, "Sam");
  expect(await page.evaluate(() => (window as any).HB.font.fold("Straße ışık"))).toBe("STRAßE IŞIK");
  expect(await ink(page, "ß")).not.toEqual(await ink(page, "SS"));
});

test("a card for José: the banner towed by the flyer carries the name, and the bar holds the accent", async ({ page }) => {
  await openWith(page, "José");
  await page.locator("#btn-start").click();
  await debug(page, (_d, game) => game.flyby());
  await advance(page, 200);
  const jet = await debug(page, (d) => ({ text: d.jet().text, bw: d.jet().bw }));
  expect(jet.text).toContain("José");
  expect(jet.bw).toBe(
    await page.evaluate((t) => (window as any).HB.font.measure(t) + 10, jet.text),
  );
  const bar = await page.evaluate((t) => (window as any).HB.font.extent(t), jet.text);
  expect(bar).toEqual({ up: 3, down: 0 });
});

test("a name decomposed in an injected spec is still drawn", async ({ page }) => {
  await openWith(page, "Jose\u0301");
  await page.locator("#btn-start").click();
  await debug(page, (_d, game) => game.flyby());
  await advance(page, 200);
  expect(await debug(page, (d) => d.jet().text)).toContain("Jose\u0301");
  expect(await page.evaluate(() => (window as any).HB.font.measure("Jose\u0301"))).toBe(15);
});

test("the opening line takes accents: the pet says it", async ({ page }) => {
  await openWith(page, "Zoë", "Ça va, Zoë? Łukasz is here");
  await page.locator("#btn-start").click();
  await advance(page, 1000);
  expect(await debug(page, (d) => (d.hero.bubbleT > 0 ? d.hero.bubble : null))).toBe("Ça va, Zoë? Łukasz is here");
});
