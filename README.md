# Happy Birthday Marketplace

Pick an occasion, a scenery, and a character, preview your pixel-art card
live, pay once, and share a permanent link.

The engine is the pastel pixel party from
[happy-birthday-site](https://github.com/mtuntang/happy-birthday-site),
imported at commit `f374664` into `apps/web/public/play/`.

Every card is a JSON `CardSpec` (schema in `packages/spec`). The engine reads
one through `js/boot.js`: `window.CARD_SPEC`, else `?spec=<url>`, else a
`postMessage` from the parent when `?preview` is set, else
`fixtures/demo.json`. `fixtures/site.json` and `fixtures/shim.json` reproduce
the two original cards. Try one:

    bun run serve apps/web/public     # then open /play/?spec=fixtures/shim.json

The welcome song is optional. With no song, the Replay song button is hidden
and the welcome-song step is skipped.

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

## Testing

    bun install
    bunx playwright install chromium   # once
    docker compose up -d               # the @hbm/db tests need Postgres
    bun test                           # packages/spec (schema, hashAnswer, editState, priceFor, ...) and packages/db
    bun run test:e2e                   # engine in a browser

The `@hbm/db` tests give each test file its own Postgres schema, migrate it from
`packages/db/prisma/migrations`, and drop it afterwards. They read `DATABASE_URL`
and fall back to the one in `.env.example`.

The tests serve `apps/web/public` with `scripts/serve.ts`, which can serve any
directory (`bun run serve <dir> [port]`).

The harness compares the canvas's logical pixels, read with `toDataURL`, not
viewport screenshots. The canvas is integer pixel art, so it renders the same
on every OS, while DOM text does not. A test run is deterministic when two
fresh pages with the same seed and the same clock advance produce
byte-identical canvas PNGs. `tests/e2e/determinism.ts` gets there by seeding
`Math.random`, pausing Playwright's fake clock before the page loads, and
moving time only with `advance(page, ms)`. Goldens use no platform suffix, so a
file recorded on Windows is compared unchanged on Linux CI.

### Pixel parity and re-recording goldens

`tests/e2e/parity.spec.ts` loads the new engine with `?spec=fixtures/site.json`
and `shim.json`, and requires the canvas to match a golden PNG in
`tests/e2e/__screenshots__/parity.spec.ts/` with 0 differing pixels. The
checkpoints are the lock before the date, the lock after it, the party 4 s after
unlocking, and the welcome F-14 flyby, each at 1280x800 and 390x844. The
goldens come from the original repos, not from this engine, so the test shows
the engine still draws what they drew.

Re-record after a deliberate change to the originals, or to the checkpoints in
`tests/e2e/checkpoints.ts`:

    bun run record-goldens

The script shallow-fetches `happy-birthday-site` and `happy-birthday-shim` at the
SHAs pinned in `scripts/record-goldens.ts`, serves each on its own port, and
replays the checkpoints against them. It needs network and git. CI replays only
the new engine against the committed goldens.

Goldens recorded on Windows pass on Linux because the harness removes the two
host differences that reached the canvas. It pins the audio sample rate to
48000, since `audio.js` draws one `Math.random()` per sample and Linux runners
default to 44100. It also pins the height of `.stage-frame`, since the canvas
fits that box and its height otherwise follows the host's fallback fonts.

`@playwright/test` is pinned to an exact version because the harness reads
Playwright internals (see `determinism.ts`).

