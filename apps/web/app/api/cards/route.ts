import { createDraft, specRevision } from "@hbm/db";
import { failureResponse } from "../../../lib/api";
import { readMutation } from "../../../lib/card-route";
import { db } from "../../../lib/db";
import { limited } from "../../../lib/limits";
import { checkNewSpecAssets } from "../../../lib/uploads";

/** Create a draft owned by the signed-in user. The body is a CardSpec. `?via=card`: they came from the end of a card they were sent. */
export async function POST(request: Request) {
  const mutation = await readMutation(request);
  if (!mutation.ok) return mutation.response;
  const refused = checkNewSpecAssets(mutation.spec); // a new card has no photos to point at
  if (refused) return failureResponse(refused);
  const tooMany = await limited(db, "card", mutation.userId);
  if (tooMany) return failureResponse(tooMany);
  const card = await createDraft(db, mutation.userId, mutation.spec, new URL(request.url).searchParams.get("via") === "card");
  return Response.json({ ...card, rev: specRevision(mutation.spec) }, { status: 201 });
}
