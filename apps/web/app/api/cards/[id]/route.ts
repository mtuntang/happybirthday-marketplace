import { getOwnedCard, saveSpec, specRevision } from "@hbm/db";
import { failureResponse, toEditStateDTO } from "../../../../lib/api";
import { readMutation } from "../../../../lib/card-route";
import { db } from "../../../../lib/db";
import { limited } from "../../../../lib/limits";
import { userFromHeaders } from "../../../../lib/session";
import { getStorage } from "../../../../lib/storage";
import { checkSpecAssets } from "../../../../lib/uploads";

type Context = { params: Promise<{ id: string }> };

/** The card, to its owner only. Anyone else, and any unknown id, gets the same 404. */
export async function GET(request: Request, { params }: Context) {
  const user = await userFromHeaders(request.headers);
  if (!user) return failureResponse({ kind: "unauthorized" });
  const card = await getOwnedCard(db, user.id, (await params).id);
  if (!card) return failureResponse({ kind: "not_found" });
  return Response.json({ id: card.id, slug: card.slug, spec: card.spec, rev: specRevision(card.spec), editState: toEditStateDTO(card.editState) });
}

/**
 * Replace the card's spec. Ownership, the edit window and the card's photos are checked first, and `saveSpec` checks the first two again as it writes.
 * `x-base-rev` is the `rev` the sender last saw. A card that holds another one is refused with 409 `changed_elsewhere`, so a second tab cannot overwrite the first.
 */
export async function PUT(request: Request, { params }: Context) {
  const mutation = await readMutation(request);
  if (!mutation.ok) return mutation.response;
  const tooMany = await limited(db, "save", mutation.userId);
  if (tooMany) return failureResponse(tooMany);
  const cardId = (await params).id;
  const refused = await checkSpecAssets({ db, storage: getStorage(), now: new Date() }, mutation.userId, cardId, mutation.spec);
  if (refused) return failureResponse(refused);
  const baseRev = request.headers.get("x-base-rev") ?? undefined;
  const result = await saveSpec(db, { cardId, ownerId: mutation.userId, spec: mutation.spec, now: new Date(), baseRev });
  if (result.ok) return Response.json({ ok: true, rev: specRevision(mutation.spec) });
  if (result.reason === "changed") return failureResponse({ kind: "changed_elsewhere" });
  if (result.reason === "photo_gone") return failureResponse({ kind: "invalid_spec", issues: [{ path: "reward.items", message: "a photo in this card was deleted" }] });
  return failureResponse({ kind: result.reason === "closed" ? "closed" : "not_found" });
}
