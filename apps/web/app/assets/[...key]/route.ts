import { db } from "../../../lib/db";
import { userFromHeaders } from "../../../lib/session";
import { getStorage } from "../../../lib/storage";
import { assetReadUrl } from "../../../lib/uploads";

// The URL it sends the browser to is a bearer token for a minute, and it must not outlive that in any
// cache. A refund has to take the images down as it takes the card down. The page's own URL is a
// secret too (`/c/<slug>`), so no `Referer` leaves with the redirect.
const HEADERS = { "cache-control": "private, no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" };

/**
 * `/assets/cards/<card id>/<file>`, a collage image. The bucket is private, so this checks who is asking and
 * sends them to a short-lived signed URL (`?download=1` makes it save-as-file). A live card's images are open to anyone with the path, as its link is.
 * Otherwise only the owner may see them. Every other request, for any reason, gets the same 404.
 */
export async function GET(request: Request) {
  const user = await userFromHeaders(request.headers);
  const { pathname, searchParams } = new URL(request.url);
  const url = await assetReadUrl({ db, storage: getStorage() }, user?.id ?? null, pathname, searchParams.get("download") === "1");
  if (url === null) return new Response("Not found", { status: 404, headers: HEADERS });
  return new Response(null, { status: 302, headers: { ...HEADERS, location: url } });
}
