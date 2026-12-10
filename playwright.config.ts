import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 4173); // engine: static server, tests/e2e
const APP_PORT = Number(process.env.APP_PORT ?? 3100); // builder: `next start`, tests/builder
const ROOT = process.env.SERVE_ROOT ?? "apps/web/public";

export default defineConfig({
  // No `{platform}` segment: goldens recorded on Windows are compared on Linux CI.
  // The harness compares canvas pixels, which do not depend on the OS.
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a retry would hide the flakiness this harness exists to rule out
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", testDir: "tests/e2e", use: { browserName: "chromium", baseURL: `http://127.0.0.1:${PORT}` } },
    { name: "builder", testDir: "tests/builder", use: { browserName: "chromium", baseURL: `http://127.0.0.1:${APP_PORT}` } },
  ],
  webServer: [
    {
      // The engine's collage `src` is `/assets/<key>`, which Next will serve. Here the fixtures stand in for it.
      command: `bun scripts/serve.ts ${ROOT} ${PORT} /assets=${ROOT}/play/fixtures/assets`,
      url: `http://127.0.0.1:${PORT}/play/`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // CI builds in its own step. Locally, build first so the tests never run against a stale build.
      command: `${process.env.CI ? "" : "bun run build && "}bun run --cwd apps/web start -p ${APP_PORT}`,
      url: `http://127.0.0.1:${APP_PORT}/play/`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: { NEXT_TELEMETRY_DISABLED: "1" },
    },
  ],
});
