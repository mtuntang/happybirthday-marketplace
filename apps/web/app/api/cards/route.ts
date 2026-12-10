import { createDraft } from "@hbm/db";
import { failureResponse } from "../../../lib/api";
import { readMutation } from "../../../lib/card-route";
import { db } from "../../../lib/db";
import { checkNewSpecAssets } from "../../../lib/uploads";

/** Create a draft owned by the signed-in user. The body is a CardSpec. */
export async function POST(request: Request) {
  const mutation = await readMutation(request);
  if (!mutation.ok) return mutation.response;
  const refused = checkNewSpecAssets(mutation.spec); // a new card has no photos to point at
  if (refused) return failureResponse(refused);
  const card = await createDraft(db, mutation.userId, mutation.spec);
  return Response.json(card, { status: 201 });
}
