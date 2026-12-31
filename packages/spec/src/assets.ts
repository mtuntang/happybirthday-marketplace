/**
 * Collage images live in a private bucket, never in the database. A card refers to one by its
 * `AssetKey`, served from our own `/assets/<AssetKey>` route. Everything here is pure: the bucket
 * client is in `@hbm/storage`, and the same rules guard the schema, the upload route and the builder.
 */

const UUID_V4 = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

const MB = 1024 * 1024;

export type MediaKind = "image" | "video";

/**
 * Upload content types we accept, and for each the one extension it maps to and the kind of media it is. SVG is
 * absent on purpose: it can carry script. A clip's kind is read back from its key's extension, so no spec field names it.
 */
const TYPES = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/gif": { ext: "gif", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
} as const;

export type AssetContentType = keyof typeof TYPES;
export type AssetExt = (typeof TYPES)[AssetContentType]["ext"];

export const assetPolicy = {
  contentTypes: Object.keys(TYPES) as readonly AssetContentType[],
  /**
   * Per kind. The server only sees bytes. The builder checks a clip's length in the browser, because nothing here can probe it.
   * `maxBytes` and `maxSeconds` are what is stored. A phone video may be picked up to `sourceMaxSeconds` and `sourceMaxBytes`,
   * because the builder cuts the chosen part (at most `maxSeconds`) and uploads only that.
   */
  limits: {
    image: { maxBytes: 5 * MB },
    video: { maxBytes: 25 * MB, maxSeconds: 15, sourceMaxSeconds: 60, sourceMaxBytes: 500 * MB },
  },
  maxItemsPerCard: 24,
  /** Of those, how many may be videos. Not in the schema: a card saved before this number went down must still open. */
  maxVideosPerCard: 10,
  /**
   * What one account may upload in all, counted when a URL is issued. Each live card adds as much again. A full card of cut clips
   * and photos is about 100 MB, so this leaves room to change them.
   */
  accountUploadBytes: 300 * MB,
} as const;

export type UploadCheck =
  | { ok: true; ext: AssetExt; kind: MediaKind }
  | { ok: false; reason: "type" | "size" | "empty" | "too-large" | "too-many" | "too-many-videos" };

/**
 * Whether one more file may be stored for a card. `currentCount` is how many collage items the card
 * already has, and `currentVideos` how many of them are videos. `contentType` is matched exactly (no parameters), because the presigned URL pins it.
 */
export function checkUpload(input: { contentType: string; bytes: number; currentCount: number; currentVideos: number }): UploadCheck {
  const { contentType, bytes, currentCount, currentVideos } = input;
  if (!Object.hasOwn(TYPES, contentType)) return { ok: false, reason: "type" };
  const { ext, kind } = TYPES[contentType as AssetContentType];
  if (!Number.isSafeInteger(bytes) || bytes < 0) return { ok: false, reason: "size" };
  if (bytes === 0) return { ok: false, reason: "empty" };
  if (bytes > assetPolicy.limits[kind].maxBytes) return { ok: false, reason: "too-large" };
  if (currentCount >= assetPolicy.maxItemsPerCard) return { ok: false, reason: "too-many" };
  if (kind === "video" && currentVideos >= assetPolicy.maxVideosPerCard) return { ok: false, reason: "too-many-videos" };
  return { ok: true, ext, kind };
}

const VIDEO_EXTS: ReadonlySet<string> = new Set(Object.values(TYPES).filter((t) => t.kind === "video").map((t) => t.ext));

/** Whether a path or key is a clip or a photo, from its extension alone. Anything else counts as a photo. */
export const mediaKindOf = (pathOrKey: string): MediaKind => (VIDEO_EXTS.has(pathOrKey.slice(pathOrKey.lastIndexOf(".") + 1)) ? "video" : "image");

export const countVideos = (items: readonly { src: string }[]): number => items.filter((item) => mediaKindOf(item.src) === "video").length;

declare const assetKeyBrand: unique symbol;
/** `cards/<card uuid>/<uuid v4>.<jpg|png|gif|webp|mp4|webm|mov>`, lower case. Only `parseAssetKey` and `newAssetKey` make one. */
export type AssetKey = string & { readonly [assetKeyBrand]: true };

const KEY = new RegExp(`^cards/(${UUID_V4})/(${UUID_V4})\\.(jpg|png|gif|webp|mp4|webm|mov)$`);
const CARD_ID = new RegExp(`^${UUID_V4}$`);
const CARD_PREFIX = new RegExp(`^cards/${UUID_V4}/$`);
const PATH_PREFIX = "/assets/";

/** Returns the key, or null for anything not in the exact shape. No normalising: `A.PNG` and `%2F` are rejected. */
export function parseAssetKey(input: unknown): AssetKey | null {
  return typeof input === "string" && KEY.test(input) ? (input as AssetKey) : null;
}

/** A fresh key for a card. Throws on a card id that is not a v4 uuid or a content type outside the policy. */
export function newAssetKey(cardId: string, contentType: string): AssetKey {
  if (!CARD_ID.test(cardId)) throw new Error("cardId must be a lower-case uuid v4");
  if (!Object.hasOwn(TYPES, contentType)) throw new Error(`content type not allowed: ${contentType}`);
  return `cards/${cardId}/${crypto.randomUUID()}.${TYPES[contentType as AssetContentType].ext}` as AssetKey;
}

/** Whether `id` is a lower-case uuid v4, the shape of every card id. */
export const isCardId = (id: string): boolean => CARD_ID.test(id);

/** The bucket prefix that holds every asset of one card, for cleanup. */
export function cardPrefix(cardId: string): string {
  if (!CARD_ID.test(cardId)) throw new Error("cardId must be a lower-case uuid v4");
  return `cards/${cardId}/`;
}

/** Whether `prefix` is exactly `cards/<uuid>/`. `@hbm/storage` refuses to delete anything wider. */
export const isCardPrefix = (prefix: string): boolean => CARD_PREFIX.test(prefix);

/** The public path a collage item's `src` carries: `/assets/<AssetKey>`. */
export const assetPath = (key: AssetKey): string => PATH_PREFIX + key;

/** The key behind a `/assets/...` path, or null. The one rule the schema applies to collage `src`. */
export function parseAssetPath(src: unknown): AssetKey | null {
  return typeof src === "string" && src.startsWith(PATH_PREFIX) ? parseAssetKey(src.slice(PATH_PREFIX.length)) : null;
}

/** A fresh key for `cardId` with the same extension, so the same kind of file, as `source`: where a copy of that file goes. */
export function newAssetKeyLike(cardId: string, source: AssetKey): AssetKey {
  if (!CARD_ID.test(cardId)) throw new Error("cardId must be a lower-case uuid v4");
  return `cards/${cardId}/${crypto.randomUUID()}.${source.slice(source.lastIndexOf(".") + 1)}` as AssetKey;
}
