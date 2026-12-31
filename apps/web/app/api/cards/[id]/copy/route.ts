import { failureResponse } from "../../../../../lib/api";
import { authorizeMutation } from "../../../../../lib/card-route";
import { copyCard } from "../../../../../lib/copy-card";
import { db } from "../../../../../lib/db";
import { limited } from "../../../../../lib/limits";
import { logEvent } from "../../../../../lib/log";
import { getStorage } from "../../../../../lib/storage";

/**
 * Make a draft that is a copy of one of the signed-in user's cards: `{id}` of the new card, to open in the builder. Someone else's
 * card is the same 404 as an unknown one. The body is not read.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth.response;
  const tooMany = await limited(db, "copy", auth.userId);
  if (tooMany) return failureResponse(tooMany);
  const cardId = (await params).id;
  try {
    const result = await copyCard({ db, storage: getStorage() }, { userId: auth.userId, cardId });
    switch (result.kind) {
      case "copied":
        return Response.json({ id: result.id }, { status: 201 });
      case "not_found":
        return failureResponse({ kind: "not_found" });
      case "unreadable":
      case "photos_missing":
        return failureResponse({ kind: "cannot_copy", reason: result.kind });
      case "no_room":
        return failureResponse({ kind: "upload_refused", reason: "quota" });
    }
  } catch (error) {
    logEvent({ evt: "card_copy_failed", cardId, error: error instanceof Error ? error.name : "unknown" }); // nothing was made: the buyer can ask again
    return failureResponse({ kind: "try_again" });
  }
}
