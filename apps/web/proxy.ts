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

/**
 * The one place the app sees a request path before Next decodes it.
 *
 * A path with a bad escape (`/assets/%zz`, `%`, an overlong `%c0%af`) makes Next throw while it decodes the
 * param, and the client gets a bare 500. Here it is a 400, for every route at once.
 *
 * `/play` becomes `/play/`: the engine loads its scripts by relative path, which only resolves under
 * the slash. The header is written by hand because `NextResponse.redirect` strips a trailing slash.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = new URL(request.url);
  if (!decodes(pathname)) return new NextResponse("Bad request", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (pathname !== "/play") return NextResponse.next();
  return new NextResponse(null, { status: 307, headers: { location: new URL(`/play/${search}`, request.url).href } });
}

// Everything but Next's own build output, which has fixed names.
export const config = { matcher: ["/((?!_next/).*)"] };
