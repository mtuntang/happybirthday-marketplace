# Happy Birthday Marketplace

Pick an occasion, a scenery, and a character, preview your pixel-art card
live, pay once, and share a permanent link.

The engine is the pastel pixel party from
[happy-birthday-site](https://github.com/mtuntang/happy-birthday-site),
imported at commit `f374664` into `apps/web/public/play/`. The import leaves
out the personal photos, the pre-rendered GIF card, and the welcome song
(`kojima-bday-mgsv-pp.m4a`), which is a copyrighted track.

[docs/architecture.md](docs/architecture.md) explains the design and lists the
build stages.

## Testing

    bun install
    bunx playwright install chromium   # once
    bun run test:e2e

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
