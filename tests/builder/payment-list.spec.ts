import { createCard, signUpViaApi, specFor } from "./accounts";
import { expect, test } from "./helpers";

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
