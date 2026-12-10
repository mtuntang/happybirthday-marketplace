import { NextResponse, type NextRequest } from "next/server";

/**
 * `/play` becomes `/play/`: the engine loads its scripts by relative path, which only resolves under
 * the slash. The header is written by hand because `NextResponse.redirect` strips a trailing slash.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = new URL(request.url);
  if (pathname !== "/play") return NextResponse.next();
  return new NextResponse(null, { status: 307, headers: { location: new URL(`/play/${search}`, request.url).href } });
}

export const config = { matcher: ["/play", "/play/"] };
