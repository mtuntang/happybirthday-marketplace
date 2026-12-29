import { TALLY_EVENTS, addTally } from "@hbm/db";
import { allowedOrigins, checkMutation, failureResponse, readJson, TALLY_BODY_LIMIT } from "../../../lib/api";
import { db } from "../../../lib/db";
import { downloader, limited } from "../../../lib/limits";

/** `{event}` from a card's page (`lib/card-page.ts`). Open to anyone, like the page, so it stores a daily count and nothing else. */
export async function POST(request: Request) {
  const rejected = checkMutation(request, allowedOrigins(request, process.env.BETTER_AUTH_URL));
  if (rejected) return failureResponse(rejected);
  const body = await readJson(request, TALLY_BODY_LIMIT);
  if (!body.ok) return failureResponse(body.failure);
  const event = TALLY_EVENTS.find((e) => e === (body.value as { event?: unknown } | null)?.event);
  if (!event) return failureResponse({ kind: "invalid_request" });
  const tooMany = await limited(db, "tally", downloader(request.headers, "tally", process.env));
  if (tooMany) return failureResponse(tooMany);
  await addTally(db, event);
  return new Response(null, { status: 204 });
}
