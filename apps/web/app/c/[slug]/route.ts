import { UnreadableCardError, getLiveCard } from "@hbm/db";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { injectSpec, isSlug, notFoundHtml, unreadableHtml } from "../../../lib/card-page";
import { db } from "../../../lib/db";
import { ENGINE_BASE } from "../../../lib/engine";
import { logEvent } from "../../../lib/log";
import { publicOrigin } from "../../../lib/origin";

// A refund must take a card down at once, and the slug is the card's only secret: nothing may cache
// the page or index it, and the engine's third-party requests must not receive the URL as `Referer`.
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex",
  "referrer-policy": "no-referrer",
};

const ENGINE_PAGE = join(process.cwd(), "public", ENGINE_BASE, "index.html");
let cached: Promise<string> | undefined;
// Cached in production. In `next dev`, read it each time so an engine edit shows up.
const enginePage = () => (process.env.NODE_ENV === "production" ? (cached ??= readFile(ENGINE_PAGE, "utf8")) : readFile(ENGINE_PAGE, "utf8"));

/** The paid card at its permanent link, or a 404 for any slug that is not live. A paid card that cannot be read gets a friendly page with a 500, and a log line with its id. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let spec;
  try {
    spec = isSlug(slug) ? await getLiveCard(db, slug) : null;
  } catch (error) {
    if (!(error instanceof UnreadableCardError)) throw error;
    logEvent({ evt: "card_unreadable", cardId: error.cardId, reason: error.reason });
    return new Response(unreadableHtml(), { status: 500, headers: HEADERS });
  }
  if (!spec) return new Response(notFoundHtml(), { status: 404, headers: HEADERS });
  return new Response(injectSpec(await enginePage(), spec, publicOrigin(request, process.env.BETTER_AUTH_URL)), { headers: HEADERS });
}
