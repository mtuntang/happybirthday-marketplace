import { headers } from "next/headers";
import { auth } from "./auth";

/** The user behind a request's session cookie, or null. Server only. */
export async function userFromHeaders(requestHeaders: Headers) {
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
}

/** The signed-in user for the current server render, or null. */
export async function currentUser() {
  return userFromHeaders(await headers());
}
