import type { Page } from "@playwright/test";
import { expect, openDesign, test } from "./helpers";

// A phone: the keyboard opens when a field is touched, and a touch on anything else takes focus away from the field
// between the touch and the click. If the page changes size in that moment, the click lands on something else.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const demoBox = (page: Page, selector = ".level-window") =>
  page.locator(selector).evaluate(async (e) => {
    await Promise.all(Array.from(e.querySelectorAll(".device, .device-slot"), (d) => d.getAnimations().map((a) => a.finished)).flat());
    const { width, height } = e.getBoundingClientRect(); // the size: where it sits depends on how far the page is scrolled
    return [width, height].map(Math.round);
  });
const typeName = async (page: Page, label: string, name: string) => {
  const field = page.getByLabel(label, { exact: true });
  await field.tap();
  await field.pressSequentially(name);
  await expect(field).toBeFocused();
  return field;
};

test("a visitor who typed a name in the demo reaches the builder with one tap on 'Continue with this card'", async ({ page }) => {
  await page.goto("/");
  await typeName(page, "Their name", "Sam");
  const next = page.getByRole("link", { name: "Continue with this card" });
  await next.evaluate((a) => a.scrollIntoView({ block: "end" })); // below the pinned demo, as a thumb finds it
  const reachable = () => next.evaluate((a) => { const r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  expect(await reachable(), "the button is not under the pinned demo").toBe(true);
  await next.tap();
  await expect(page).toHaveURL(/\/design/);
  await expect(page.locator("#name")).toHaveValue("Sam");
});

test("the pinned demo keeps its box when the field loses focus, wherever the visitor touches next", async ({ page }) => {
  await page.goto("/");
  await typeName(page, "Their name", "Sam");
  const typing = await demoBox(page);
  const targets = {
    "another field": () => page.getByLabel("Your message", { exact: true }).tap(),
    "a choice of scenery": () => page.getByRole("group", { name: "Scenery", exact: true }).locator("label.pack").nth(1).tap(),
    "the header of the demo": () => page.locator(".level-window .level-bar > span").first().tap(),
    "nothing in particular": () => page.getByRole("heading", { name: "Make it theirs" }).tap(),
    "the button": () => page.getByRole("button", { name: "Open the wish card" }).tap(),
  };
  for (const [what, touch] of Object.entries(targets)) {
    await typeName(page, "Their name", "");
    await page.getByLabel("Their name", { exact: true }).evaluate((e) => e.scrollIntoView({ block: "start" }));
    expect(await demoBox(page), `before touching ${what}`).toEqual(typing);
    await touch();
    expect(await demoBox(page), `after touching ${what}`).toEqual(typing);
  }
  await page.getByLabel("Their name", { exact: true }).evaluate((e: HTMLInputElement) => e.blur());
  expect(await demoBox(page), "after the field loses focus").toEqual(typing);
});

for (const label of ["Their name", "Your message"])
  test(`with the keyboard open (520 px of screen), the ${label.toLowerCase()} field is in view under the pinned demo`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.goto("/");
    const field = page.getByLabel(label, { exact: true });
    await field.tap(); // the browser scrolls the field into view, keeping the margin the page asks for
    await field.evaluate((e) => e.scrollIntoView({ block: "nearest" }));
    const pinned = (await page.locator(".level-window").boundingBox())!;
    const box = (await field.boundingBox())!;
    expect(box.y, "not under the demo").toBeGreaterThanOrEqual(pinned.y + pinned.height);
    expect(box.y + box.height, "not below the screen").toBeLessThanOrEqual(520);
  });

test("the builder's pinned preview keeps its box when the field loses focus", async ({ page }) => {
  await openDesign(page);
  const pinned = ".preview";
  await page.getByLabel("Name", { exact: true }).evaluate((e) => e.scrollIntoView({ block: "start" }));
  await typeName(page, "Name", "Sam");
  const typing = await demoBox(page, pinned);
  await page.getByRole("heading", { name: "Design your card" }).tap(); // takes the focus away, as a touch on the page does
  await expect(page.getByLabel("Name", { exact: true })).not.toBeFocused();
  expect(await demoBox(page, pinned)).toEqual(typing);
});
