import { UPLOAD_BODY_LIMIT, failureResponse, readJson } from "../../../../../lib/api";
import { authorizeMutation } from "../../../../../lib/card-route";
import { db } from "../../../../../lib/db";
import { limited } from "../../../../../lib/limits";
import { getStorage } from "../../../../../lib/storage";
import { issueUpload } from "../../../../../lib/uploads";

/**
 * Ask to upload one collage image. The answer is a key and a URL: the browser PUTs the bytes straight to the
 * bucket, then adds `{src}` to the card's spec. Nothing is stored here, so nothing needs undoing if it never does.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorizeMutation(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request, UPLOAD_BODY_LIMIT);
  if (!body.ok) return failureResponse(body.failure);
  const tooMany = await limited(db, "upload", auth.userId);
  if (tooMany) return failureResponse(tooMany);
  const result = await issueUpload({ db, storage: getStorage(), now: new Date() }, auth.userId, (await params).id, body.value);
  return result.ok ? Response.json(result.upload) : failureResponse(result.failure);
}
