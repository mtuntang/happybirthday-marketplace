import { markOpened } from "@hbm/db";
import { allowedOrigins, checkMutation, failureResponse, readJson, TALLY_BODY_LIMIT } from "../../../lib/api";
import { isSlug } from "../../../lib/card-page";
import { db } from "../../../lib/db";
import { downloader, limited } from "../../../lib/limits";
import { userFromHeaders } from "../../../lib/session";

/** `{slug}` from a card's page when its party starts. The answer is the same for every slug, so it does not tell which cards exist. */
export async function POST(request: Request) {
  const rejected = checkMutation(request, allowedOrigins(request, process.env.BETTER_AUTH_URL));
  if (rejected) return failureResponse(rejected);
  const body = await readJson(request, TALLY_BODY_LIMIT);
  if (!body.ok) return failureResponse(body.failure);
  const slug = (body.value as { slug?: unknown } | null)?.slug;
  if (typeof slug !== "string" || !isSlug(slug)) return failureResponse({ kind: "invalid_request" });
  const tooMany = await limited(db, "tally", downloader(request.headers, "tally", process.env));
  if (tooMany) return failureResponse(tooMany);
  await markOpened(db, slug, (await userFromHeaders(request.headers))?.id ?? null);
  return new Response(null, { status: 204 });
}
