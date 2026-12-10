import { failureResponse } from "../../../../../../lib/api";
import { authorizeMutation } from "../../../../../../lib/card-route";
import { db } from "../../../../../../lib/db";
import { getStorage } from "../../../../../../lib/storage";
import { discardAsset } from "../../../../../../lib/uploads";

/** Delete one image of the card. The builder sends it after it has saved the card without that image. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth.response;
  const { id, file } = await params;
  const result = await discardAsset({ db, storage: getStorage(), now: new Date() }, auth.userId, id, file);
  return result.ok ? Response.json({ ok: true }) : failureResponse(result.failure);
}
