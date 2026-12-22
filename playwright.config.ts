import { defineConfig, devices } from "@playwright/test";
import { E2E_STRIPE_PORT, E2E_STRIPE_SECRET_KEY, E2E_STRIPE_URL, E2E_WEBHOOK_SECRET, e2eDatabaseUrl } from "./scripts/e2e-env";

const PORT = Number(process.env.PORT ?? 4173); // engine: static server, tests/e2e
const APP_PORT = Number(process.env.APP_PORT ?? 3100); // builder: `next start`, tests/builder
const ROOT = process.env.SERVE_ROOT ?? "apps/web/public";
// Off unless PW_REUSE=1. Reuse tests whatever already answers on the port, which may be another checkout's
// server and not this one, so a busy port must fail the run instead of passing against the wrong app.
const REUSE_SERVER = process.env.PW_REUSE === "1";

// The builder suite signs users in, so the app needs a database and a Better Auth secret. The data
// goes in its own schema (see scripts/e2e-env.ts), and the secret is a fixed fake: it protects nothing.
process.env.E2E_DATABASE_URL = e2eDatabaseUrl(); // for the seeding script, which the workers run
process.env.E2E_STRIPE_URL = E2E_STRIPE_URL; // for the specs that drive the fake Stripe
const APP_ORIGIN = `http://127.0.0.1:${APP_PORT}`;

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
      reuseExistingServer: REUSE_SERVER,
    },
    {
      // A stand-in for Stripe's API. The app reaches it through STRIPE_API_BASE, so no test needs a key.
      command: "bun scripts/fake-stripe.ts",
      url: `${E2E_STRIPE_URL}/__fake/requests`,
      reuseExistingServer: REUSE_SERVER,
      env: { STRIPE_PORT: String(E2E_STRIPE_PORT) },
    },
    {
      // CI builds in its own step. Locally, build first so the tests never run against a stale build.
      // `e2e-db.ts` gives the suite an empty, migrated schema each time the server starts.
      command: `bun scripts/e2e-db.ts && ${process.env.CI ? "" : "bun run build && "}bun run --cwd apps/web start -p ${APP_PORT}`,
      url: `http://127.0.0.1:${APP_PORT}/play/`,
      reuseExistingServer: REUSE_SERVER,
      timeout: 180_000,
      env: {
        NEXT_TELEMETRY_DISABLED: "1",
        DATABASE_URL: e2eDatabaseUrl(),
        BETTER_AUTH_URL: APP_ORIGIN,
        BETTER_AUTH_SECRET: "e2e-fake-secret-not-for-real-use-0000000000",
        STRIPE_SECRET_KEY: E2E_STRIPE_SECRET_KEY,
        STRIPE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
        STRIPE_API_BASE: E2E_STRIPE_URL,
        RESEND_API_KEY: "re_e2e_fake",
        EMAIL_FROM: "Pixel Party <e2e@example.test>",
        EMAIL_API_BASE: E2E_STRIPE_URL, // the same fake keeps the emails
        // Each test sends its own x-forwarded-for to get its own rate-limit bucket (tests/builder/accounts.ts).
        // Production leaves this unset, so no header is trusted.
        TRUSTED_IP_HEADER: "x-forwarded-for",
        // The specs say where a visitor is with this header (tests/builder/checkout.spec.ts). Production names its host's header.
        COUNTRY_HEADER: "x-test-country",
      },
    },
  ],
});
