import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "./auth";

/** The user behind a request's session cookie, or null. Server only. */
export async function userFromHeaders(requestHeaders: Headers) {
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
}

/** The signed-in user for the current server render, or null. Cached per render: the layout and the page both ask. */
export const currentUser = cache(async () => userFromHeaders(await headers()));
