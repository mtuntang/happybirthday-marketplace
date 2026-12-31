import { getOwnedCard, saveSpec, specRevision } from "@hbm/db";
import { failureResponse, toEditStateDTO } from "../../../../lib/api";
import { authorizeMutation, readMutation } from "../../../../lib/card-route";
import { db } from "../../../../lib/db";
import { limited } from "../../../../lib/limits";
import { userFromHeaders } from "../../../../lib/session";
import { getStorage } from "../../../../lib/storage";
import { checkSpecAssets } from "../../../../lib/uploads";
import { deleteDraft } from "../../../../lib/delete-card";
import { logEvent } from "../../../../lib/log";
import { paymentGateway } from "../../../../lib/stripe";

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

/**
 * Delete a draft with its files. Someone else's card and a card that is already gone are the same 404, so asking twice is
 * harmless and ids cannot be probed. A paid or refunded card is never deleted (409).
 */
export async function DELETE(request: Request, { params }: Context) {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth.response;
  const tooMany = await limited(db, "remove", auth.userId);
  if (tooMany) return failureResponse(tooMany);
  const cardId = (await params).id;
  try {
    const result = await deleteDraft({ db, gateway: paymentGateway(), storage: getStorage() }, { userId: auth.userId, cardId });
    switch (result.kind) {
      case "deleted":
        return Response.json({ ok: true });
      case "not_found":
        return failureResponse({ kind: "not_found" });
      case "has_payment":
        return failureResponse({ kind: "has_payment", reason: result.reason });
      case "payment_in_progress":
        return failureResponse({ kind: "payment_in_progress" });
      case "payments_unavailable":
        return failureResponse({ kind: "payments_unavailable" });
    }
  } catch (error) {
    logEvent({ evt: "card_delete_failed", cardId, error: error instanceof Error ? error.name : "unknown" }); // the card is still there: the buyer can ask again
    return failureResponse({ kind: "try_again" });
  }
}
