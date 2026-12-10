import { createDraft } from "@hbm/db";
import { readMutation } from "../../../lib/card-route";
import { db } from "../../../lib/db";

/** Create a draft owned by the signed-in user. The body is a CardSpec. */
export async function POST(request: Request) {
  const mutation = await readMutation(request);
  if (!mutation.ok) return mutation.response;
  const card = await createDraft(db, mutation.userId, mutation.spec);
  return Response.json(card, { status: 201 });
}
