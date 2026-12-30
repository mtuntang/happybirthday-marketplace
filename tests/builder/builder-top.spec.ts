import { expect, test } from "./helpers";

// A link opens the next page at its top. The builder is long, so opening it part way down hides its title and the name field.
for (const [size, viewport] of Object.entries({ "a phone": { width: 390, height: 844 }, "a desktop": { width: 1280, height: 800 } }))
  test(`on ${size}, the builder opens at its top from far down the homepage`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.getByLabel("Their name", { exact: true }).fill("Sam");
    const next = page.getByRole("link", { name: "Continue with this card" });
    await next.evaluate((a) => a.scrollIntoView({ block: "end" }));
    expect(await page.evaluate(() => scrollY), "the homepage is scrolled").toBeGreaterThan(500);
    await next.evaluate((a: HTMLElement) => a.click()); // where a tap lands is demo-tap's business
    await expect(page).toHaveURL(/\/design/);
    await expect(page.locator("#name")).toHaveValue("Sam");
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });
