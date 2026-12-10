import { allowedOrigins, checkMutation, failureResponse, readSpec } from "./api";
import { userFromHeaders } from "./session";
import type { CardSpec } from "@hbm/spec";

export type Mutation = { ok: true; userId: string; spec: CardSpec } | { ok: false; response: Response };

/**
 * Everything a POST or PUT to the card API checks before it touches the database, in order:
 * origin and content type, then the session, then the body. Each failure is a ready response.
 */
export async function readMutation(request: Request): Promise<Mutation> {
  const rejected = checkMutation(request, allowedOrigins(request, process.env.BETTER_AUTH_URL));
  if (rejected) return { ok: false, response: failureResponse(rejected) };
  const user = await userFromHeaders(request.headers);
  if (!user) return { ok: false, response: failureResponse({ kind: "unauthorized" }) };
  const parsed = await readSpec(request);
  if (!parsed.ok) return { ok: false, response: failureResponse(parsed.failure) };
  return { ok: true, userId: user.id, spec: parsed.spec };
}
