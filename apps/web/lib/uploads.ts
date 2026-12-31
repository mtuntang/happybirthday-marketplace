// The collage image rules the routes apply, with the database and the bucket passed in. The route
// files only read the request and turn the result into a response, so `bun test` runs this with a
// fake bucket.
import { canReadCardAssets, getOwnedCard, giveUpAsset, readableCardSpec, reserveUpload, type PrismaClient } from "@hbm/db";
import { getOwnedCardAsStored } from "@hbm/db";
import { assetPath, checkUpload, collageKeys, countVideos, newAssetKey, parseAssetKey, parseAssetPath, type AssetKey, type CardSpec } from "@hbm/spec";
import type { Storage } from "@hbm/storage";
import type { ApiFailure } from "./api";
import { collageKeyProblems, type AssetProblem } from "./collage";
import { downloadItems, saveName, zipName } from "./download";

export type AssetStorage = Pick<Storage, "presignUpload" | "presignRead" | "headAsset" | "deleteAsset">;
export type Deps = { db: PrismaClient; storage: AssetStorage; now: Date };

/** How long a redirect to an image may be used. The browser follows it at once, so a short life costs nothing. */
export const READ_REDIRECT_SECONDS = 60;
/** How long an upload URL may be used, or until the card's edit window ends if that is sooner: the URL writes to the bucket without asking us again. */
const UPLOAD_SECONDS = 10 * 60;

/** The card, if it is this user's and its edit window is not over. Otherwise the failure to report. A card this version cannot read has a null `spec`: it shows no photo, and its owner can still repair it. */
async function editableCard({ db, now }: Deps, userId: string, cardId: string) {
  const card = await getOwnedCardAsStored(db, userId, cardId, now);
  if (!card) return { ok: false as const, failure: { kind: "not_found" } satisfies ApiFailure };
  if (card.editState.kind === "closed") return { ok: false as const, failure: { kind: "closed" } satisfies ApiFailure };
  return { ok: true as const, card };
}

export type IssuedUpload = { key: AssetKey; src: string; uploadUrl: string };

/** What the builder asks for before it PUTs a file: a key for the card and a URL that accepts exactly that file. */
export async function issueUpload(deps: Deps, userId: string, cardId: string, body: unknown): Promise<{ ok: true; upload: IssuedUpload } | { ok: false; failure: ApiFailure }> {
  const { contentType, bytes } = (typeof body === "object" && body !== null ? body : {}) as { contentType?: unknown; bytes?: unknown };
  if (typeof contentType !== "string" || typeof bytes !== "number") return { ok: false, failure: { kind: "invalid_json" } };

  const found = await editableCard(deps, userId, cardId);
  if (!found.ok) return found;

  const { spec, editState } = found.card;
  const expiresIn = editState.kind === "open" ? Math.min(UPLOAD_SECONDS, Math.floor((editState.until.getTime() - deps.now.getTime()) / 1000)) : UPLOAD_SECONDS;
  if (expiresIn < 1) return { ok: false, failure: { kind: "closed" } };
  const items = spec?.reward.kind === "collage" ? spec.reward.items : [];
  const check = checkUpload({ contentType, bytes, currentCount: items.length, currentVideos: countVideos(items) });
  if (!check.ok) return { ok: false, failure: { kind: "upload_refused", reason: check.reason } };
  if (!(await reserveUpload(deps.db, { ownerId: userId, cardId, bytes }))) {
    // Out of room, or the card was deleted a moment ago.
    return { ok: false, failure: (await getOwnedCard(deps.db, userId, cardId, deps.now)) ? { kind: "upload_refused", reason: "quota" } : { kind: "not_found" } };
  }

  const key = newAssetKey(cardId, contentType);
  const uploadUrl = await deps.storage.presignUpload(key, { contentType, contentLength: bytes, expiresIn });
  return { ok: true, upload: { key, src: assetPath(key), uploadUrl } };
}

/**
 * Whether `spec` may be saved onto card `cardId`, as far as its images go. Every image must be this card's and used once,
 * and every image the saved card does not already show must be in the bucket. The ones already saved were
 * checked when they were added, and `discardAsset` never deletes one the saved card shows, so a save
 * that changes nothing about the images costs no bucket call.
 */
export async function checkSpecAssets(deps: Deps, userId: string, cardId: string, spec: CardSpec): Promise<ApiFailure | null> {
  const found = await editableCard(deps, userId, cardId);
  if (!found.ok) return found.failure;
  const problems = await assetProblems(deps.storage, cardId, spec, new Set(found.card.spec ? collageKeys(found.card.spec) : []));
  return problems.length ? { kind: "invalid_spec", issues: problems } : null;
}

/** The same check for a card that does not exist yet. Nothing in the bucket can be its image, so any collage item is refused. */
export const checkNewSpecAssets = (spec: CardSpec): ApiFailure | null => {
  const problems = collageKeyProblems(null, spec);
  return problems.length ? { kind: "invalid_spec", issues: problems } : null;
};

async function assetProblems(storage: AssetStorage, cardId: string, spec: CardSpec, alreadySaved: ReadonlySet<AssetKey>): Promise<AssetProblem[]> {
  const keyProblems = collageKeyProblems(cardId, spec);
  if (keyProblems.length) return keyProblems;
  if (spec.reward.kind !== "collage") return [];
  const checked = await Promise.all(
    spec.reward.items.map(async (item, i): Promise<AssetProblem[]> => {
      const key = parseAssetPath(item.src);
      if (key === null || alreadySaved.has(key) || (await storage.headAsset(key)) !== null) return [];
      return [{ path: `reward.items.${i}.src`, message: "this photo was not uploaded" }];
    }),
  );
  return checked.flat();
}

/**
 * Delete one image of a card. The saved card must not show it: the builder saves the card without the
 * image first, so a card that is live never has a hole in it. A key of another card is a 404, like any
 * other id that is not the user's.
 */
export async function discardAsset(deps: Deps, userId: string, cardId: string, file: string): Promise<{ ok: true } | { ok: false; failure: ApiFailure }> {
  const found = await editableCard(deps, userId, cardId);
  if (!found.ok) return found;
  const key = parseAssetKey(`cards/${cardId}/${file}`);
  if (key === null) return { ok: false, failure: { kind: "not_found" } };
  if (!(await giveUpAsset(deps.db, { cardId, key }))) return { ok: false, failure: { kind: "in_use" } };
  await deps.storage.deleteAsset(key);
  return { ok: true };
}

/**
 * Where `/assets/...` sends this request, or null for a 404. `pathname` is the raw path, so nothing was decoded
 * on the way: only an exact `AssetKey` gets through. A missing card, an unpaid card of someone else and a
 * refunded card are all the same null. With `download`, the URL makes the browser save the file as `maya-02.mp4`.
 */
export async function assetReadUrl({ db, storage }: Pick<Deps, "db" | "storage">, userId: string | null, pathname: string, download = false): Promise<string | null> {
  const key = parseAssetPath(pathname);
  if (key === null) return null;
  const cardId = key.split("/")[1] as string; // `cards/<card uuid>/<file>`
  if (!download) return (await canReadCardAssets(db, { cardId, userId })) ? storage.presignRead(key, { expiresIn: READ_REDIRECT_SECONDS }) : null;
  const spec = await readableCardSpec(db, { cardId, userId });
  return spec && storage.presignRead(key, { expiresIn: READ_REDIRECT_SECONDS, downloadAs: saveName(spec, key) });
}

export type CardDownload = { fileName: string; files: { name: string; key: AssetKey }[] };

/**
 * Every file of card `cardId`'s collage, under the same access rule as one image: anyone for a live card, the owner
 * otherwise. Null (a 404) for a card that is not readable or holds no files. It names the files and does not sign them:
 * the zip reads them one after another, at the pace of the client, and a URL signed for the 24th file now would be
 * stale by the time a slow client got there. The caller signs each one (`READ_REDIRECT_SECONDS`) as it opens it.
 */
export async function cardDownload({ db }: Pick<Deps, "db">, userId: string | null, cardId: string): Promise<CardDownload | null> {
  const spec = await readableCardSpec(db, { cardId, userId });
  const items = spec ? downloadItems(spec) : [];
  if (!spec || items.length === 0) return null;
  return { fileName: zipName(spec), files: items.map(({ key, entry }) => ({ name: entry, key })) };
}
