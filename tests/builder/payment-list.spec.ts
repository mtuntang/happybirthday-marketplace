import { createCard, expect, signUpViaApi, specFor, test } from "./accounts";

for (const width of [320, 390, 1280])
  test(`at ${width} px, a payment's details stay beside its amount`, async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL);
    const card = await createCard(page.request, baseURL, specFor("Sam"));
    // A second checkout expires the first, so the list holds a short status and a long one.
    for (let i = 0; i < 2; i++) expect((await page.request.post("/api/checkout", { headers: { origin: baseURL! }, data: { cardId: card.id } })).status()).toBe(200);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard");
    await page.locator("summary", { hasText: "Payment" }).click();
    const box = async (text: string, nth: number) => (await page.locator(".order").nth(nth).getByText(text).boundingBox())!;
    const left: number[] = [];
    for (const [nth, status] of ["not finished", "expired, not charged"].entries()) {
      const amount = await box("$7 USD", nth);
      for (const text of [status, "202"]) {
        const detail = await box(text, nth);
        expect(detail.x, `${text} starts to the right of the amount`).toBeGreaterThan(amount.x + amount.width);
        if (text === status || width < 600) left.push(Math.round(detail.x));
      }
    }
    expect(new Set(left).size, "every detail starts on the same line").toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

test("a payment that was not finished has a button that goes on with it, and every line has the same colour", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL);
  const card = await createCard(page.request, baseURL, specFor("Sam"));
  for (let i = 0; i < 2; i++) expect((await page.request.post("/api/checkout", { headers: { origin: baseURL! }, data: { cardId: card.id } })).status()).toBe(200);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.locator("summary", { hasText: "Payment" }).click();
  const colours = await page.locator(".order span").evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).color))]);
  expect(colours).toHaveLength(1);
  await expect(page.getByRole("link", { name: "Try again" })).toHaveCount(0); // the older one is replaced by the newer one
  const finish = page.getByRole("link", { name: "Finish paying" });
  expect((await finish.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await finish.click();
  await page.waitForURL(/\/pay\/cs_test_|\/design/);
  const anyway = page.getByRole("button", { name: "Pay anyway" }); // the test card keeps the sample letter, so the builder may ask first
  await expect(async () => {
    if (await anyway.isVisible()) await anyway.click();
    expect(page.url()).toMatch(/\/pay\/cs_test_/);
  }).toPass();
});
