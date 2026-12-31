// What `/c/<slug>` serves: the engine's index.html with the card's spec embedded. Pure string
// functions, so `bun test` can throw hostile specs at them.
import type { CardSpec } from "@hbm/spec";
import { ENGINE_BASE, packScripts, preloadTags } from "./engine";
import { SHARE_SIZE, sharePicture } from "./share";

/** A slug is 22 base62 characters (see `generateSlug` in @hbm/db). Anything else cannot be a card, so it never reaches the database. */
export const isSlug = (value: string): boolean => /^[0-9A-Za-z]{22}$/.test(value);

/**
 * JSON that is safe inside an inline `<script>`. `<`, `>` and `&` become `\u003c`-style escapes, so
 * `</script>` and `<!--` cannot end or reopen the script, and the two line separators that older
 * JavaScript treats as newlines are escaped too. The result is still valid JSON and the same value.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/**
 * Counts, once for each browser and card, that the card was opened, was finished, and led to a "Make a card" tap. A link preview runs
 * no script, so it is not counted. The mark that says "counted" stays in the visitor's browser. `/api/tally` gets the event's name only.
 * When the party starts, `/api/opened` gets the card's slug, so its owner can see that it was opened.
 * The "finished" mark is also how a card knows, on a later visit, that this browser won it: `HB.finishedBefore` (read before the engine loads).
 */
const TALLY = `<script>(() => {
    const post = (path, body) => fetch(path, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
    const keyOf = (event) => "hbm:tally:" + event + ":" + location.pathname;
    const tally = (event) => {
      const key = keyOf(event);
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { /* storage is blocked: count it */ }
      post("/api/tally", { event });
    };
    window.HB = window.HB || {};
    try { HB.finishedBefore = !!localStorage.getItem(keyOf("finished")); } catch { /* storage is blocked: no way back to the reward */ }
    tally("opened");
    addEventListener("hb:started", () => post("/api/opened", { slug: location.pathname.split("/")[2] }));
    addEventListener("hb:reward", () => tally("finished"));
    addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest(".make-one")) tally("make_tapped"); });
  })();</script>`;

const HEAD = "<head>";
const BOOT = '<script src="js/boot.js"></script>';

/**
 * What a chat app shows for the link. Everyone in the chat sees it, so it says that there is a card and nothing from the card:
 * no name, no words, no photo. `origin` is ours, never text from the card.
 */
function shareTags(spec: CardSpec, origin: string): string {
  const title = "Someone made you a card you can play", text = "Meet a tiny pet, play its games and find what is hidden inside.";
  const picture = `${origin}${sharePicture(spec.occasion)}`;
  return [
    ["property", "og:type", "website"], ["property", "og:site_name", "Pixel Party"], ["property", "og:title", title], ["property", "og:description", text],
    ["property", "og:image", picture], ["property", "og:image:width", SHARE_SIZE.width], ["property", "og:image:height", SHARE_SIZE.height], ["property", "og:image:alt", "A pixel art party with a pet and a cake"],
    ["name", "twitter:card", "summary_large_image"], ["name", "description", text],
  ].map(([kind, key, value]) => `  <meta ${kind}="${key}" content="${value}" />`).join("\n");
}

/**
 * The engine page for one card. `<base>` goes first in `<head>`, so the engine's relative URLs
 * (`js/*.js`, fonts) resolve under `ENGINE_BASE` although the page is served from `/c/<slug>`.
 * `boot.js` prefers `window.CARD_SPEC` over `?spec=`, so the stored card wins.
 * Replacement strings are functions, because a `$&` in the spec would otherwise be expanded.
 */
export function injectSpec(html: string, spec: CardSpec, origin: string): string {
  if (!html.includes(HEAD) || !html.includes(BOOT)) throw new Error("public/play/index.html changed: injectSpec needs <head> and the boot.js script tag");
  return html
    .replace(HEAD, () => `${HEAD}\n  <base href="${ENGINE_BASE}" />\n${shareTags(spec, origin)}`)
    .replace(BOOT, () => `${preloadTags(packScripts(spec))}\n  <script>window.CARD_SPEC = ${jsonForScript(spec)};</script>\n  ${TALLY}\n  ${BOOT}`);
}

/** The page for a paid card that cannot be read. The recipient is told to ask the sender: there is no help address to give. */
export const unreadableHtml = (): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>This card can't be opened</title>
  <link rel="stylesheet" href="${ENGINE_BASE}style.css" />
  <style>
    .nf { min-height: 100dvh; display: grid; place-content: center; justify-items: center; gap: 18px; padding: 24px; text-align: center; font-size: 11px; line-height: 1.8; }
    .nf h1 { font-size: clamp(18px, 6vw, 36px); color: var(--cream); text-shadow: 3px 3px 0 var(--ink); }
    .nf p { max-width: 36ch; }
  </style>
</head>
<body>
  <main class="nf">
    <p aria-hidden="true">♥ ♥ ♥</p>
    <h1>Sorry!</h1>
    <p>This card can't be opened right now.</p>
    <p>Please tell the person who sent it to you.</p>
  </main>
</body>
</html>
`;

/** The page for a slug that is not a live card. It does not say whether the card exists, is unpaid or was refunded. */
export const notFoundHtml = (): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>Card not found</title>
  <link rel="stylesheet" href="${ENGINE_BASE}style.css" />
  <style>
    .nf { min-height: 100dvh; display: grid; place-content: center; justify-items: center; gap: 18px; padding: 24px; text-align: center; font-size: 11px; line-height: 1.8; }
    .nf h1 { font-size: clamp(22px, 8vw, 48px); color: var(--cream); text-shadow: 3px 3px 0 var(--ink); }
    .nf .btn { text-decoration: none; }
  </style>
</head>
<body>
  <main class="nf">
    <p aria-hidden="true">♥ ♥ ♥</p>
    <h1>404</h1>
    <p>This card isn't here. The link may be wrong, or the card is not live.</p>
    <a class="btn btn-pink" href="/">Make a card</a>
  </main>
</body>
</html>
`;
