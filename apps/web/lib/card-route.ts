import { allowedOrigins, checkMutation, failureResponse, readSpec } from "./api";
import { userFromHeaders } from "./session";
import type { CardSpec } from "@hbm/spec";

export type Authorized = { ok: true; userId: string; email: string } | { ok: false; response: Response };

/** What every POST or PUT to our own API checks before it reads the body: origin and content type, then the session. */
export async function authorizeMutation(request: Request): Promise<Authorized> {
  const rejected = checkMutation(request, allowedOrigins(request, process.env.BETTER_AUTH_URL));
  if (rejected) return { ok: false, response: failureResponse(rejected) };
  const user = await userFromHeaders(request.headers);
  if (!user) return { ok: false, response: failureResponse({ kind: "unauthorized" }) };
  return { ok: true, userId: user.id, email: user.email };
}

export type Mutation = { ok: true; userId: string; spec: CardSpec } | { ok: false; response: Response };

/** `authorizeMutation`, then the body as a `CardSpec`. Each failure is a ready response. */
export async function readMutation(request: Request): Promise<Mutation> {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth;
  const parsed = await readSpec(request);
  if (!parsed.ok) return { ok: false, response: failureResponse(parsed.failure) };
  return { ok: true, userId: auth.userId, spec: parsed.spec };
}
