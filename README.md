# Pixel Party

Pick an occasion, a scenery, and a character, preview your pixel-art card
live, pay once, and share a permanent link.

The 8-bit card engine started with the pastel artwork from
[happy-birthday-site](https://github.com/mtuntang/happy-birthday-site),
imported at commit `f374664` into `apps/web/public/play/`.

## Running the app

    bun install
    bun run dev          # http://localhost:3000, the builder is at /design

`apps/web` is a Next.js app (App Router). `/` is the landing page and `/design` is the card
builder: pick an occasion, a scenery and a character, fill in the name, message (and the pet's first words), lock and reward,
and watch the real engine render the card in a live preview. Signed out, a draft stays in this
browser's `localStorage`. Signed in, "Save to my account" stores it on the server, and later edits
autosave, and the reward can be a letter or a collage of your own photos, GIFs and short clips (a saved card only, since
they live in the bucket). Pick a video of up to a minute, choose up to 15 seconds of it, and the browser cuts
and shrinks it to a small MP4 before it uploads. `/dashboard` lists your cards and their orders. "Continue to checkout" pays for a
card with Stripe (see Payment).

For a production build, run `bun run build` and then `bun run start` (port 3000). `bun run
typecheck` checks the app, the packages, the scripts and the tests. After you add a pack to the catalog, run
`bun run thumbs` to render its thumbnails for the pick-lists (it redraws all of them from the pack
data, and the output is the same every run), and commit the PNGs.
Then run `bun run share-pictures` to draw the link picture and the email scenes of the new pack, and commit
the result. A test fails until you do. To draw one scene again, add part of its name, as in
`bun run share-pictures birthday-moon-cat`.

Every card is a JSON `CardSpec` (schema in `packages/spec`). The engine reads
one through `js/boot.js`: `window.CARD_SPEC`, else `?spec=fixtures/<name>.json`, else a
`postMessage` from the parent when `?preview` is set, else
`fixtures/demo.json`. `fixtures/site.json` and `fixtures/shim.json` reproduce
the two original cards. `fixtures/christmas-cat-snowy.json` is a Christmas card
with a cat on a snowy night, and `fixtures/anniversary-bunny-beach.json` an
anniversary card with a bunny on a sunset beach (password SUNSET). Try one:

    bun run serve apps/web/public     # then open /play/?spec=fixtures/shim.json

[docs/architecture.md](docs/architecture.md) explains the design and lists the
build stages.

## Database

Cards and orders live in PostgreSQL 17 through Prisma (`packages/db`). Start the
database and apply the migrations:

    cp .env.example .env
    docker compose up -d       # or: bun run db:up, which also waits until Postgres is ready
    bun run db:migrate

If port 5432 is taken, set `HBM_DB_PORT` for `docker compose` and use the same port in
`DATABASE_URL`. After you edit `packages/db/prisma/schema.prisma`, run
`bun run db:migrate:dev` to create a migration. `bun install` runs `prisma generate`.

## Asset storage

Collage photos live in a private S3-compatible bucket (`packages/storage`): MinIO locally, Cloudflare R2 in
production. Start MinIO, which also creates the `hbm-assets` bucket:

    bun run storage:up         # or: docker compose up -d

The `S3_*` variables in `.env.example` point at it. They are MinIO's dev-only credentials. If port 9000 or
9001 is taken, set `HBM_S3_PORT` or `HBM_S3_CONSOLE_PORT` for `docker compose` and match `S3_ENDPOINT`.
The browser PUTs photos straight to the bucket, so `S3_ENDPOINT` must be an address the browser can reach.
MinIO allows any origin. R2 allows none until you tell it to, so run this once for the live site, with `BETTER_AUTH_URL`
set to its address and the `S3_*` variables set to the R2 bucket:

    bun run storage:cors --set    # without --set it only checks

It replaces the bucket's CORS rules with one that allows `PUT` and `GET` and the `Content-Type` header from the site, then
asks the bucket the way a browser would. Changing the rule needs an R2 key with [Admin Read & Write](https://developers.cloudflare.com/r2/api/tokens/#permissions).
Use that key for this command only, and give the site itself an Object Read & Write key for this one bucket. If the
bucket refuses the rule, the command prints it for you to paste into the R2 dashboard.

The official `minio/minio` image is no longer published, so `docker-compose.yml` pins a frozen Bitnami build.

## Accounts

Sign-in uses [Better Auth](https://www.better-auth.com/docs/installation) with email and password,
stored through the Prisma client in `@hbm/db`. There is no OAuth, so there are no provider keys to
get. The setup follows the [Next.js integration](https://www.better-auth.com/docs/integrations/next)
page: the handler is mounted at `apps/web/app/api/auth/[...all]/route.ts`, and pages check the
session on the server (`apps/web/lib/session.ts`).

Set these in `.env` (`.env.example` has working local values):

| Variable             | What it is |
| -------------------- | ---------- |
| `DATABASE_URL`       | Postgres, as above. Run `bun run db:migrate` once. |
| `BETTER_AUTH_SECRET` | Signs sessions. 32 or more random characters: `openssl rand -base64 32`. Production needs its own. |
| `BETTER_AUTH_URL`    | The origin the app is served from, such as `http://localhost:3000`. It must match the address bar, or sign-in is refused as cross-origin. |
| `TRUSTED_IP_HEADER`  | Production only. The one header your host sets to the real client IP. See below. Unset by default. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Production only. Sends the "Forgot your password?" email through [Resend](https://resend.com). `EMAIL_FROM` must be on a domain verified there. Unset, password reset is off in production, and `bun run dev` prints the link in the terminal. |

### Behind a proxy: `TRUSTED_IP_HEADER`

Better Auth rate-limits sign-in and sign-up per client IP. Its own default reads `X-Forwarded-For`, which
a client can send itself, so every request could claim a new IP and never hit the limit. This app
therefore trusts no header unless `TRUSTED_IP_HEADER` names one (`apps/web/lib/client-ip.ts`, following
[Better Auth's rate-limit guide](https://www.better-auth.com/docs/concepts/rate-limit#connecting-ip-address)).
Unset, nothing can be spoofed, but all visitors share one limit per route, so set it before you deploy.
Use a header your host sets itself and overwrites on every request, and make sure clients cannot reach
the app except through that host.

| Host | `TRUSTED_IP_HEADER` | `COUNTRY_HEADER` (see [Payment](#payment)) | Source |
| ---- | ------------------- | ------------------------------------------ | ------ |
| Vercel | `x-vercel-forwarded-for` | `x-vercel-ip-country` | [Vercel request headers](https://vercel.com/docs/headers/request-headers) |
| Fly.io | `fly-client-ip` | none: Fly lists no country header, so put Cloudflare in front | [Fly.io request headers](https://docs.fly.io/networking/request-headers) |
| Cloudflare in front of the origin | `cf-connecting-ip` | `cf-ipcountry` | [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/), [IP geolocation](https://developers.cloudflare.com/network/ip-geolocation/) |

Behind Cloudflare and another host (Cloudflare to Fly, say), use the Cloudflare header: the host's own
header would hold Cloudflare's address. Playwright sets `TRUSTED_IP_HEADER=x-forwarded-for` because each
test sends its own `X-Forwarded-For`.

The `.env` lives at the repo root. `apps/web/next.config.ts` loads it, because Next only reads the
app's own folder. A variable already in the environment wins over the file.

The pages are `/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password`, `/dashboard` (signed in only) and `/design?card=<id>`. The card
API is `POST /api/cards`, `GET /api/cards/:id` and `PUT /api/cards/:id`. Only the owner can read or
change a card, and anyone else gets a 404, the same as for an id that does not exist.

## Serving a paid card

`/c/<slug>` is a route handler (`apps/web/app/c/[slug]/route.ts`), not a static file. It looks the
slug up with `getLiveCard`, then returns the engine's `index.html` with three changes: a
`<base>` at the top of `<head>`, so the engine's relative URLs still resolve, a preload for each of the
card's packs, and a `<script>window.CARD_SPEC = ...</script>` before `boot.js`. The spec is JSON-escaped (`<`, `>`, `&`
and the two Unicode line separators become `\u` escapes), so no field can close the script tag. A card
with no paid order, a refunded one, and a slug that is not 22 base62 characters all get the same 404
page. Every response sends `Cache-Control: private, no-store` (a refund takes effect on the next
request), `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer` (the slug is the secret, so no
request may carry it).

## Payment

A card is free to design. Making it live costs 8 CAD for a buyer in Canada and 7 USD for everyone else,
paid once (`priceFor` in `packages/spec`, the only place the two prices are written). Paying
uses [Stripe Checkout](https://docs.stripe.com/payments/checkout): the buyer leaves for Stripe's page and
comes back. The buyer gets the card's permanent `/c/<slug>` link and 7 days to edit it.

| Piece | Where |
| --- | --- |
| `POST /api/checkout {cardId}` | `apps/web/app/api/checkout/route.ts`, logic in `lib/checkout.ts`. Owner only, JSON and `Origin` guarded. Prices the card from the country in the request's headers, never from the body. Closes the buyer's earlier unpaid sessions for the card, creates a Checkout Session and a pending order, answers `{url}`. A live card answers 409 with its link. |
| `fulfill(sessionId)` | `lib/fulfill.ts`. Asks Stripe what happened and makes the order match. The only code that marks an order paid. Safe to run twice or at once. A second payment for a live card is refunded, and so is one that comes after the order expired or for a wrong amount. |
| `POST /api/stripe/webhook` | `lib/webhook.ts`. Verifies the signature on the raw body (400 if bad), then `checkout.session.completed` and `async_payment_succeeded` call `fulfill`, `checkout.session.expired` and `async_payment_failed` expire the order, `charge.refunded` refunds it and takes the card down, and so does `charge.dispute.closed` when the dispute was lost. 2xx only after the database write, so Stripe retries a failure. |
| `/checkout/success` | Calls `fulfill` itself, so the buyer lands on the dashboard even if the webhook is late. |
| `lib/stripe.ts` | The only module that touches the Stripe SDK. It turns Stripe's Adaptive Pricing off, which would otherwise show a buyer in the UK pounds instead of the USD price our site showed. |
| `lib/country.ts` | Reads the visitor's country from the header `COUNTRY_HEADER` names. The server turns it into a price and passes that to the landing page and the builder, so the price on screen and the price charged come from one rule. |

Request bodies are capped before they are parsed: 64 KB for `/api/cards`, `/api/cards/:id` and
`/api/checkout`, and 1 MB for the webhook (413 over the cap). The server writes one JSON log line per
webhook event and per `fulfill` run (type, ids and outcome, never card contents or emails).

| Variable | What it is |
| --- | --- |
| `STRIPE_SECRET_KEY` | API key, `sk_test_...` in test mode. Unset: checkout answers 503 and the rest of the app works. |
| `STRIPE_WEBHOOK_SECRET` | Webhook signing secret, `whsec_...`. |
| `STRIPE_API_BASE` | Optional. Points the SDK at another host. Tests set it to the fake Stripe. |
| `COUNTRY_HEADER` | Production only. The one header your host sets to the visitor's two-letter country. See below. Unset by default. Unlike `TRUSTED_IP_HEADER`, it is read on every request, so a malformed value makes `/`, `/design` and checkout answer 500: check the home page after setting it. |

### Prices by country: `COUNTRY_HEADER`

The host looks up the visitor's IP and sends the country in a request header. The header's name depends on
the host, so `COUNTRY_HEADER` names it (`apps/web/lib/country.ts`, read the way `TRUSTED_IP_HEADER` is). Use the
column in the [host table](#behind-a-proxy-trusted_ip_header): `x-vercel-ip-country` on Vercel, `cf-ipcountry`
behind Cloudflare. Cloudflare needs its IP geolocation setting on. Fly.io lists no country header, so Fly needs
Cloudflare in front of it.

A value of `CA` costs 8 CAD. Anything else costs 7 USD: another country, a missing header, a value that is
not two letters, and Cloudflare's `XX` (unknown) and `T1` (Tor). **With `COUNTRY_HEADER` unset, everyone is charged
USD**, so a Canadian buyer pays 7 USD until you set it. A visitor can fake the header if clients can reach the app
without passing through the host, so route all traffic through it. The worst case is that someone pays the
other real price.

Locally you can try both: set `COUNTRY_HEADER=x-test-country` in `.env` and send that header with a browser
extension or `curl -H 'x-test-country: CA' localhost:3000`.

### Test with real Stripe

No test in this repo uses a real key. They run against a fake (below). This is how to try the real
thing yourself, in Stripe's test mode, where no money moves. This path has not been run end to end, because
no keys were available when it was written.

1. Use a Stripe account in **test mode** (the Dashboard's test mode or a sandbox). Open Developers > API keys and copy the **Secret key** (`sk_test_...`).
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `stripe login`.
3. In a terminal, run `stripe listen --forward-to localhost:3000/api/stripe/webhook`. It prints a signing secret, `whsec_...`. Leave it running.
4. In `.env` (copied from `.env.example`), set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to those two values. Leave `STRIPE_API_BASE` unset. `BETTER_AUTH_URL` must be `http://localhost:3000`, since Stripe sends the buyer back to it.
5. Start the database (`bun run db:up`, then `bun run db:migrate`) and the app (`bun run dev`). Restart the app after any `.env` change.
6. At <http://localhost:3000/design>, sign up, design a card and click **Continue to checkout**. On Stripe's page pay with card `4242 4242 4242 4242`, any future expiry, any CVC and any postal code.
7. Check that (the price is 7 USD with `COUNTRY_HEADER` unset, and 8 CAD when the header it names says `CA`):
   - the buyer lands on `/dashboard?paid=<card id>`, which shows the card's `/c/<slug>` link and "editable until" a date 7 days away;
   - `stripe listen` shows `checkout.session.completed` answered `200`, and the server log has a `stripe_webhook` line with `"outcome":"settled"`;
   - the dashboard lists the order as `$7 USD` or `$8 CAD`, `paid`, with a Receipt link, and `/c/<slug>` shows the card.
8. Refund the payment in full (Dashboard > Payments > the payment > Refund, or `stripe refunds create --payment-intent pi_...`). `stripe listen` should show `charge.refunded` answered `200`, `/c/<slug>` should now be a 404, and the order should read `refunded`.
9. Other cases worth a look. Start a checkout, then `stripe checkout sessions expire cs_test_...`: the order becomes `expired`. Pay with `4000 0000 0000 0002`: Stripe declines it and the order stays awaiting payment. Click Continue to checkout twice: the first session is closed and only the second can be paid.

For a deployed site, add a webhook endpoint at `https://<host>/api/stripe/webhook` (Developers > Webhooks) for
`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`,
`charge.refunded` and `charge.dispute.closed`, and use that endpoint's signing secret as `STRIPE_WEBHOOK_SECRET`.

### Trying it with no keys

`bun scripts/fake-stripe.ts` starts the fake Stripe API the tests use. Run the app with
`STRIPE_API_BASE=http://127.0.0.1:12112`, `STRIPE_SECRET_KEY=sk_test_fake_key_for_tests_only` and any
`STRIPE_WEBHOOK_SECRET`. The redirect goes to a stand-in page on the fake. It has no pay button: mark a session
paid with `curl -X POST http://127.0.0.1:12112/__fake/pay/<session id>`, then open `/checkout/success?session_id=<session id>`.

### Put it online

`Dockerfile` and `fly.toml` run the site on [Fly.io](https://fly.io), with Neon for Postgres, R2 for photos and Cloudflare in front.
Before the first deploy you need a domain on Cloudflare, a Neon database in AWS us-east-1, and a private R2 bucket.

1. Create the app: `fly apps create pixel-party`. If the name is taken, choose another and change `app` in `fly.toml`.
2. Set the secrets with `fly secrets set NAME=value`:
   - `DATABASE_URL`: Neon's direct connection string, not the pooled one. Migrations need a direct connection.
   - `BETTER_AUTH_SECRET` and `ORIGIN_SECRET`: two different values from `openssl rand -base64 32`.
   - `BETTER_AUTH_URL`: the site's address, such as `https://cards.example`.
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`: from R2.
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM`: when you have them. Checkout and password reset are off without them.
3. Run `fly deploy`. It builds the image, runs the migrations, then starts the new version. If a migration fails, the old version keeps running.
4. Point the domain at the app: run `fly certs add <domain>` and add the DNS records it prints in Cloudflare, with the proxy on.
5. In Cloudflare, turn IP geolocation on. Then add a request header Transform Rule for all requests that sets
   `x-origin-secret` to the value of `ORIGIN_SECRET`.
6. Let the site upload to the bucket: run `bun run storage:cors --set` once, as described in [Asset storage](#asset-storage).
7. Check it: `https://<domain>/` answers 200, and `https://<app>.fly.dev/` answers 403.

Step 5 matters. Fly gives the app an address of its own, and a request sent there could fake its IP address and its
country. With `ORIGIN_SECRET` set, the app refuses every request that did not come through Cloudflare, except `/healthz`.
Without it, `fly.toml`'s Cloudflare headers make the app answer 503 to everything, so the deploy fails its health check.

### Backups

`.github/workflows/backup.yml` copies the live database to a private bucket once a day. Each run also restores the new
copy into an empty Postgres, and stores it only if that works. The newest 30 copies stay. Neon's free plan can go back
only 6 hours, so these copies are for damage that is found later. Photos are not in them.

To turn it on:

1. Create a second private R2 bucket, only for the copies, and an Object Read & Write key for that bucket alone. Do not give this key to the site.
2. In GitHub, under Settings > Secrets and variables > Actions, add the secrets `BACKUP_DATABASE_URL` (Neon's direct connection
   string), `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY`.
3. On the same page, add the variable `BACKUPS` with the value `on`.
4. Under Actions, open **backup** and choose **Run workflow**. Check that the run passes.

GitHub emails you when a run fails. In a public repo it also [switches the schedule off](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) after 60 days without activity, so look at the last run now and then.

To restore, make a new empty database. Set `RESTORE_DATABASE_URL` to its direct connection string and set the four `BACKUP_S3_*` variables. Then run:

    bun scripts/backup-db.ts --restore latest    # or the name of one copy, such as db/2026-12-27T09-17-00.dump

It refuses a database that already has the tables. Look at the restored data, then point the site's `DATABASE_URL` at the new database.

### Daily jobs

    bun run outreach                   # cards bought, opened and finished, and sales from the "Make a card" link, for the last 30 days
    bun run check:payments             # compare the last 3 days of payments with Stripe. Read-only, exits 1 on a mismatch
    bun run clean:photos               # list the photos of unpaid cards nobody touched for 90 days
    bun run clean:photos --delete      # delete them, for good

Both read `.env`. See "Scheduled jobs" in `docs/architecture.md`.

## Testing

    bun install
    bunx playwright install chromium   # once
    docker compose up -d               # the @hbm/db tests need Postgres, the @hbm/storage tests need MinIO
    bun test                           # packages/spec (incl. the pack catalog), packages/db, packages/storage and apps/web
    bun run typecheck
    bun run build                      # the builder suite runs against `next start`
    bun run test:e2e                   # engine suite (tests/e2e) and builder suite (tests/builder)

The builder suite also signs users up, saves cards and opens `/c/<slug>`, so it needs Postgres. It
runs in its own schema (`e2e`, or `E2E_DB_SCHEMA`) of the database in `DATABASE_URL`. `scripts/e2e-db.ts`
drops and migrates that schema each time the server starts, and the app gets a fixed fake
`BETTER_AUTH_SECRET`. Playwright also starts a fake Stripe API (`scripts/fake-stripe/server.ts`) and points the app at it
with `STRIPE_API_BASE`, so no test needs a key. It is a small stateful server that implements only the calls
the app makes, and it refuses a wrong key, an unknown or missing parameter and a bad value the way Stripe does.
`tests/builder/checkout.spec.ts` drives it: it marks a session paid in the fake and posts a webhook signed with the
Stripe SDK's own signing code. The fake stands in for `stripe-mock`, which keeps no state (per its README), so a session it creates never
becomes paid, and this flow needs one that does. Other specs mark a
card paid with `scripts/e2e-seed.ts`, which calls `@hbm/db` directly. Set `PORT`, `APP_PORT` and `STRIPE_PORT` (default 12112)
to run the suite beside another one. If any of them is busy, Playwright stops with "is already used"
instead of testing the process that holds it. `PW_REUSE=1` opts in to reusing a server you started yourself.

`E2E_SAFARI=1` runs only the tests tagged `@safari`, in WebKit, the engine of Safari and of every iPhone browser. CI does this
on Linux in its `safari` job. Do not trust it on Windows: Playwright's WebKit there plays no video and draws at half speed.
To add a test to the set, give it `{ tag: "@safari" }`. Keep the set small, because every one of these also runs in Chromium.

The `@hbm/db` tests give each test file its own Postgres schema, migrate it from
`packages/db/prisma/migrations`, and drop it afterwards. They read `DATABASE_URL`
and fall back to the one in `.env.example`.

The `@hbm/storage` tests read the `S3_*` variables and fall back to the MinIO dev credentials. They create
the bucket if it is missing, and each test removes the card prefix it wrote.

The engine suite serves `apps/web/public` with `scripts/serve.ts`, which can serve any
directory (`bun run serve <dir> [port] [/prefix=dir ...]`). The `/prefix=dir` arguments mount another directory under a URL
prefix. The suite mounts `/assets` on `fixtures/assets`, so the site card's collage `src` paths resolve. The builder suite (`tests/builder`) runs against
`next start` on port 3100. Locally Playwright builds the app before it starts the server, and CI
builds in a separate step. Run one suite with `E2E_ENGINE_ONLY=1 bunx playwright test`
(engine, which then needs no build, database or bucket) or `bunx playwright test --project=builder`. The builder suite saves screenshots of `/` and `/design` at desktop and
phone size to `test-results/screenshots/`.

CI runs these suites in parallel jobs (`.github/workflows/ci.yml`). `main` accepts a commit only when the
`all-checks` job has passed on it, and that job passes only when every other job succeeded.

The harness compares the canvas's logical pixels, read with `toDataURL`, not
viewport screenshots. The canvas is integer pixel art, so it renders the same
on every OS, while DOM text does not. A test run is deterministic when two
fresh pages with the same seed and the same clock advance produce
byte-identical canvas PNGs. `tests/e2e/determinism.ts` gets there by seeding
`Math.random`, pausing Playwright's fake clock before the page loads, and
moving time only with `advance(page, ms)`. Goldens use no platform suffix, so a
file recorded on Windows is compared unchanged on Linux CI.

### Packs

`tests/e2e/packs.spec.ts` covers every occasion x scenery x character in the
catalog. Each session checks the goal text, clicks through every
mini-game, blows out the candles and reaches the reward. Three portrait sessions
cover overlapping targets on narrow screens. The suite also checks the
candle age rule per occasion, that every scenery's sky moves and then stops under
`prefers-reduced-motion`, the moon's and the beach sun's gags, the party and
flyby of every combination that parity does not pin, and one lock per occasion and scenery, against
`tests/e2e/__screenshots__/packs.spec.ts/`. A scenery with a sun or moon needs a row in
`CELESTIAL` in that file, and the test says so when it is missing.
Those goldens freeze the art. Re-record them after a deliberate art change:

    bunx playwright test --project chromium packs.spec.ts parity.spec.ts --update-snapshots

To judge the art by eye, write one labelled PNG of every combination at the lock,
the party and the flyby, upscaled 3x:

    bun scripts/contact-sheet.ts         # test-results/contact-sheet.png
    PACK=bunny bun scripts/contact-sheet.ts docs/screens/contact-sheet-bunny.png   # the nine with one pack

### Visual regression tests for the two original cards

`tests/e2e/parity.spec.ts` loads `fixtures/site.json` and `fixtures/shim.json`
and checks the current artwork against
`tests/e2e/__screenshots__/parity.spec.ts/retro/` with zero pixel tolerance.
It captures the lock before and after the date, the party four seconds after
unlocking and the welcome flyby at 1280×800 and 390×844.

Goldens recorded on Windows pass on Linux because the harness removes the two
host differences that reached the canvas. It pins the audio sample rate to
48000, since `audio.js` draws one `Math.random()` per sample and Linux runners
default to 44100. It also pins the height of `.stage-frame`, since the canvas
fits that box and its height otherwise follows the host's fallback fonts.

`@playwright/test` is pinned to an exact version because the harness reads
Playwright internals (see `determinism.ts`).

