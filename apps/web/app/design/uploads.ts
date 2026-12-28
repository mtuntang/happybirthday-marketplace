// The builder's side of photo and clip uploads: ask the server for a key, PUT the bytes to the bucket, delete one.
// `describeFailure` and `refusalMessage` are pure, and `bun test` covers them.
import { assetPolicy, parseAssetPath, type AssetContentType } from "@hbm/spec";
import type { UploadRefusal } from "../../lib/api";
import { MAX_MB } from "./images";
import { MAX_CLIP_MB } from "./clips";

/** One sentence per reason `checkUpload` can refuse. The numbers come from `assetPolicy`, so they cannot drift. */
export const refusalMessage: Record<UploadRefusal, string> = {
  type: "Only JPEG, PNG, GIF and WebP photos, and MP4, WebM and MOV clips, can be added.",
  size: "This file's size is not valid.",
  empty: "This file is empty.",
  "too-large": `This file is over its limit: ${MAX_MB} MB for a photo, ${MAX_CLIP_MB} MB for a clip.`,
  "too-many": `A card holds at most ${assetPolicy.maxItemsPerCard} photos and clips.`,
  "too-many-videos": `A card holds at most ${assetPolicy.maxVideosPerCard} videos. You can still add photos.`,
  quota: "Your account has used all its upload space. Each card you pay for adds more.",
};

const NETWORK = "The file did not upload. Check your connection and try again.";

/** What the buyer is told when the upload request is answered with `status` and `body`. */
export function describeFailure(status: number, body: unknown): string {
  const { error, reason } = (typeof body === "object" && body !== null ? body : {}) as { error?: unknown; reason?: unknown };
  if (status === 401) return "You are signed out. Sign in again to add photos and clips.";
  if (status === 404) return "This card is no longer in your account.";
  if (status === 409) return "This card is final: its edit window has ended, so photos and clips can't be added.";
  if (status === 429) return "You have added a lot of files in the last hour. Try again a little later.";
  if (status === 422 && error === "upload_refused" && typeof reason === "string" && Object.hasOwn(refusalMessage, reason)) return refusalMessage[reason as UploadRefusal];
  return NETWORK;
}

export type UploadOutcome = { ok: true; src: string } | { ok: false; message: string };

/** Send `blob` to the bucket and report 0..1 as it goes. `fetch` cannot report upload progress, so this is an XHR. */
function putWithProgress(url: string, blob: Blob, contentType: string, onProgress: (done: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", contentType); // signed into the URL: the bucket refuses any other
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.send(blob); // Content-Length is the blob's size, which is the length the URL was signed for
  });
}

const JSON_HEADERS = { "content-type": "application/json" };

/** Upload one prepared photo or clip to `cardId`. On success it is in the bucket and `src` is ready for the spec. */
export async function uploadMedia(cardId: string, blob: Blob, contentType: AssetContentType, onProgress: (done: number) => void): Promise<UploadOutcome> {
  try {
    const res = await fetch(`/api/cards/${encodeURIComponent(cardId)}/assets`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ contentType, bytes: blob.size }) });
    if (!res.ok) return { ok: false, message: describeFailure(res.status, await res.json().catch(() => null)) };
    const { src, uploadUrl } = (await res.json()) as { src: string; uploadUrl: string };
    return (await putWithProgress(uploadUrl, blob, contentType, onProgress)) ? { ok: true, src } : { ok: false, message: NETWORK };
  } catch {
    return { ok: false, message: NETWORK };
  }
}

/**
 * `gone`: the photo is not in the bucket, whether or not this call removed it, or can never be removed.
 * `kept`: the saved card still shows it, so try again after the next save. `failed`: try again later.
 */
export type DiscardOutcome = "gone" | "kept" | "failed";

export async function discardPhoto(cardId: string, src: string): Promise<DiscardOutcome> {
  const key = parseAssetPath(src);
  if (key === null) return "gone";
  const file = key.split("/")[2] as string; // `cards/<card>/<file>`
  try {
    const res = await fetch(`/api/cards/${encodeURIComponent(cardId)}/assets/${encodeURIComponent(file)}`, { method: "DELETE", headers: JSON_HEADERS });
    if (res.ok || res.status === 404) return "gone";
    const body = (await res.json().catch(() => null)) as { error?: string; reason?: string } | null;
    if (res.status === 409) return body?.error === "in_use" ? "kept" : "gone"; // closed: the card is final and keeps its photos
    return "failed";
  } catch {
    return "failed";
  }
}
