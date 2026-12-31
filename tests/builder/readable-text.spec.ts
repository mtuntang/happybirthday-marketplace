import { expect, test } from "./helpers";

/** WCAG contrast of an element's text on `background`, or on its own background colour. */
const contrast = (el: Element, background: string | null) => {
  const rgb = (colour: string) => {
    const c = document.createElement("canvas").getContext("2d")!;
    c.fillStyle = colour;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const light = (colour: string) => {
    const [r, g, b] = rgb(colour).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const style = getComputedStyle(el);
  const [hi, lo] = [light(style.color), light(background ?? style.backgroundColor)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const DARKEST_CHECK = "#ff94bb"; // the darkest pink of the page behind the form

test("a grey button, an error and a note can all be read", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design");
  await page.locator("#name").fill("Sam~"); // the font cannot draw "~"
  await expect(page.locator("#name-error")).not.toBeEmpty();
  const checkout = page.getByRole("button", { name: "Continue to checkout" });
  await expect(checkout).toBeDisabled();
  expect(await checkout.evaluate(contrast, null)).toBeGreaterThanOrEqual(4.5);
  expect(await page.locator("#name-error").evaluate(contrast, DARKEST_CHECK)).toBeGreaterThanOrEqual(4.5);
  expect(await page.locator("#checkout-note").evaluate(contrast, DARKEST_CHECK)).toBeGreaterThanOrEqual(4.5);
  for (const small of ["#name-error", "#checkout-note"]) await expect(page.locator(small)).toHaveCSS("font-weight", "600");
});

test("the locked reward button in the game can be read", async ({ page }) => {
  await page.goto("/play/");
  await page.locator("#btn-start").click();
  const reward = page.locator(".btn-reward");
  await expect(reward).toHaveAttribute("aria-disabled", "true");
  expect(await reward.evaluate(contrast, null)).toBeGreaterThanOrEqual(4.5);
});
