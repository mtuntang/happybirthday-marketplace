import { NextResponse, type NextRequest } from "next/server";

/** Whether every `%` escape in the path decodes, which is what Next does to a dynamic segment before our handler runs. */
function decodes(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return true;
  } catch {
    return false;
  }
}

/** Set by Cloudflare on every request it passes on (a Transform Rule). See "Put it online" in the README. */
export const ORIGIN_SECRET_HEADER = "x-origin-secret";

/** The app is told to believe a header that only Cloudflare sets, but it has no way to know that a request came through Cloudflare. */
const missingOriginSecret = (): boolean => !process.env.ORIGIN_SECRET && [process.env.TRUSTED_IP_HEADER, process.env.COUNTRY_HEADER].some((name) => name?.trim().toLowerCase().startsWith("cf-"));

/**
 * The one place the app sees a request path before Next decodes it.
 *
 * With `ORIGIN_SECRET` set, only requests that came through Cloudflare get in. The host also gives the app an address of its
 * own, and a request sent straight there could fake the headers named by `TRUSTED_IP_HEADER` and `COUNTRY_HEADER`.
 * `/healthz` answers before that check, because the host's health check does not come through Cloudflare.
 *
 * With a Cloudflare header trusted and no `ORIGIN_SECRET`, every request is a 503, the health check too. A deploy that forgot
 * the secret then fails, and the version before it keeps running.
 *
 * A path with a bad escape (`/assets/%zz`, `%`, an overlong `%c0%af`) makes Next throw while it decodes the
 * param, and the client gets a bare 500. Here it is a 400, for every route at once.
 *
 * `/play` becomes `/play/`: the engine loads its scripts by relative path, which only resolves under
 * the slash. The header is written by hand because `NextResponse.redirect` strips a trailing slash.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = new URL(request.url);
  if (missingOriginSecret()) {
    console.error("ORIGIN_SECRET is not set, but TRUSTED_IP_HEADER or COUNTRY_HEADER names a Cloudflare header. See \"Put it online\" in the README.");
    return new NextResponse("Service unavailable", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  if (pathname === "/healthz") return new NextResponse("ok", { headers: { "cache-control": "no-store" } });
  const secret = process.env.ORIGIN_SECRET;
  if (secret && request.headers.get(ORIGIN_SECRET_HEADER) !== secret) return new NextResponse("Forbidden", { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (!decodes(pathname)) return new NextResponse("Bad request", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (pathname !== "/play") return NextResponse.next();
  return new NextResponse(null, { status: 307, headers: { location: new URL(`/play/${search}`, request.url).href } });
}

// Everything but Next's own build output, which has fixed names.
export const config = { matcher: ["/((?!_next/).*)"] };
