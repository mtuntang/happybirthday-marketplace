import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 4173);
const ROOT = process.env.SERVE_ROOT ?? "apps/web/public";

export default defineConfig({
  testDir: "tests/e2e",
  // No `{platform}` segment: goldens recorded on Windows are compared on Linux CI.
  // The harness compares canvas pixels, which do not depend on the OS.
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a retry would hide the flakiness this harness exists to rule out
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `bun scripts/serve.ts ${ROOT} ${PORT}`,
    url: `http://127.0.0.1:${PORT}/play/`,
    reuseExistingServer: !process.env.CI,
  },
});
