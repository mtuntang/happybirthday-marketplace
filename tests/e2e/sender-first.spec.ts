// Who the card is from comes first: the title screen says it, small, under the recipient's name. A card with a password has no title
// screen, so there it stands in the header, and only once the password is in.
import { expect, test, type Page } from "@playwright/test";
import { COMBOS, PASSWORD, openCombo } from "./combos";
import { advance } from "./determinism";
import { unlock } from "./unlock";

const combo = COMBOS.find((c) => c.id === "birthday-meadow-pup")!;
const OPEN = { lock: { opensOn: null, password: null } };
const from = (name: string) => ({ message: { body: "", from: name } });
const LONGEST = "Ángela Ñúñez-Öztürk Çéçé"; // 24 letters with accents: the most the sender's box allows

const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;

test.describe("a card without a password", () => {
  test("the title screen says who it is from, under the name", async ({ page }) => {
    await openCombo(page, combo, { name: "Mia", age: 7 }, { ...OPEN, ...from("Sam") });
    await expect(page.locator("#start-name")).toHaveText("for Mia");
    await expect(page.locator("#start-from")).toHaveText("from Sam");
    const [name, sender, button] = [await box(page, "#start-name"), await box(page, "#start-from"), await box(page, "#btn-start")];
    expect(sender.y, "under the name").toBeGreaterThanOrEqual(name.y + name.height - 1);
    expect(sender.y + sender.height, "above the button").toBeLessThanOrEqual(button.y);
    expect(await page.locator("#start-from").evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), "small, but readable").toBeGreaterThanOrEqual(10);
  });

  test("a sender that needs two lines is centred, with no word alone on a line", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openCombo(page, combo, { name: "Mia", age: 7 }, { ...OPEN, ...from("Grandma and Grandpa Leo") });
    const rows = await page.locator("#start-from").evaluate((el) => {
      const text = el.firstChild!, tops: number[] = [];
      for (const m of text.textContent!.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(text, m.index!);
        r.setEnd(text, m.index! + m[0].length);
        tops.push(Math.round(r.getBoundingClientRect().top));
      }
      return { words: [...new Set(tops)].map((t) => tops.filter((x) => x === t).length), align: getComputedStyle(el).textAlign };
    });
    expect(rows.align).toBe("center");
    for (const words of rows.words) expect(words, "words on a line").toBeGreaterThan(1);
  });

  test("a card with no sender shows no line and leaves no gap", async ({ page }) => {
    await openCombo(page, combo, { name: "Mia", age: 7 }, { ...OPEN, ...from("") });
    await expect(page.locator("#start-from")).toBeHidden();
    await expect(page.locator("#from")).toBeHidden();
  });

  test("the title screen is the same size with the line as without it, apart from the line", async ({ page }) => {
    await openCombo(page, combo, { name: "Mia", age: 7 }, { ...OPEN, ...from("") });
    const plain = await box(page, ".start-card");
    await openCombo(page, combo, { name: "Mia", age: 7 }, { ...OPEN, ...from("Sam") });
    const withLine = await box(page, ".start-card");
    expect(withLine.width).toBe(plain.width);
    expect(withLine.height - plain.height, "one short line").toBeLessThan(30);
  });

  for (const width of [320, 390]) {
    test(`the longest name with accents fits the card at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 640 });
      await openCombo(page, combo, { name: "Ángela Ñúñez-Öztürk", age: 7 }, { ...OPEN, ...from(LONGEST) });
      await expect(page.locator("#start-from")).toHaveText(`from ${LONGEST}`);
      const [card, line] = [await box(page, ".start-card"), await box(page, "#start-from")];
      expect(card.x, "the card stays on the screen").toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(width);
      expect(line.x).toBeGreaterThanOrEqual(card.x);
      expect(line.x + line.width).toBeLessThanOrEqual(card.x + card.width);
      expect(await page.locator("#start-from").evaluate((e) => e.scrollWidth <= e.clientWidth + 1), "no text spills out of its line").toBe(true);
      const button = await box(page, "#btn-start");
      expect(button.y + button.height, "the button is still on the screen").toBeLessThanOrEqual(640);
    });
  }
});

test.describe("a card with a password", () => {
  test("the sender is not shown on the lock screen, and shows once the password is in", async ({ page }) => {
    await openCombo(page, combo, { name: "Mia", age: 7 }, from("Sam"));
    await advance(page, 500);
    await expect(page.locator("#lock")).toBeVisible();
    for (const id of ["#start-from", "#from"]) {
      const at = await box(page, id).catch(() => null);
      const hit = at && (await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("#lock") !== null, [at.x + at.width / 2, at.y + at.height / 2]));
      expect(hit !== false, `${id} is hidden behind the lock`).toBe(true);
    }
    await unlock(page, PASSWORD);
    await advance(page, 1000);
    await expect(page.locator("#from")).toBeVisible();
    await expect(page.locator("#from")).toHaveText("from Sam");
    const [name, sender] = [await box(page, "#subtitle"), await box(page, "#from")];
    expect(sender.y, "under the title").toBeGreaterThanOrEqual(name.y + name.height - 1);
  });

  // The line takes room from the party, which is as tall as the screen allows. It must cost no more than its own height, and the
  // longest name wraps to a second line at most, so it never pushes the party or the buttons off a small phone.
  for (const [width, height] of [[390, 844], [390, 664], [320, 568]]) {
    test(`the line costs the party no more than its own height at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const stage = async (name: string) => {
        await openCombo(page, combo, { name: "Mia", age: 7 }, from(name));
        await unlock(page, PASSWORD);
        await advance(page, 1000);
        return { stage: await box(page, "#stage"), line: await page.locator("#from").boundingBox(), bar: await box(page, ".toolbar") };
      };
      const plain = await stage("");
      const withLine = await stage(LONGEST);
      expect(withLine.stage.width).toBe(plain.stage.width);
      expect(plain.stage.height - withLine.stage.height).toBeLessThanOrEqual(withLine.line!.height + 4);
      expect(withLine.line!.y + withLine.line!.height, "the line is above the party").toBeLessThanOrEqual(withLine.stage.y);
      expect(withLine.bar.y + withLine.bar.height, "the buttons stay on the screen").toBeLessThanOrEqual(height);
    });
  }
});
