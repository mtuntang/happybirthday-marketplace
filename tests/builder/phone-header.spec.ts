import { signUpViaApi } from "./accounts";
import { expect, test } from "./helpers";

for (const width of [390, 360])
  test(`signed in at ${width} px, the header is one row`, async ({ page, baseURL }) => {
    await signUpViaApi(page.request, baseURL, "Maximiliana Featherstone");
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard");
    const middle = async (name: string, role: "link" | "button") => {
      const box = (await page.getByRole("banner").getByRole(role, { name }).boundingBox())!;
      return Math.round(box.y + box.height / 2);
    };
    const logo = await middle("♥ Pixel Party", "link");
    expect(Math.abs((await middle("My Cards", "link")) - logo)).toBeLessThanOrEqual(2);
    expect(Math.abs((await middle("Sign out", "button")) - logo)).toBeLessThanOrEqual(2);
  });

test("on a desktop, the header still shows who is signed in", async ({ page, baseURL }) => {
  await signUpViaApi(page.request, baseURL, "Mia");
  await page.goto("/dashboard");
  await expect(page.getByRole("banner").getByText("Mia")).toBeVisible();
});
