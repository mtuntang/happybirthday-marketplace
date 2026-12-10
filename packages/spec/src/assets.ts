/**
 * Collage images live in a private bucket, never in the database. A card refers to one by its
 * `AssetKey`, served from our own `/assets/<AssetKey>` route. Everything here is pure: the bucket
 * client is in `@hbm/storage`, and the same rules guard the schema, the upload route and the builder.
 */

const UUID_V4 = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

/** Upload content types we accept, and the one extension each maps to. SVG is absent on purpose: it can carry script. */
const EXT_BY_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
} as const;

export type AssetContentType = keyof typeof EXT_BY_TYPE;
export type AssetExt = (typeof EXT_BY_TYPE)[AssetContentType];

export const assetPolicy = {
  contentTypes: Object.keys(EXT_BY_TYPE) as readonly AssetContentType[],
  maxBytes: 5 * 1024 * 1024,
  maxItemsPerCard: 24,
} as const;

export type UploadCheck =
  | { ok: true; ext: AssetExt }
  | { ok: false; reason: "type" | "size" | "empty" | "too-large" | "too-many" };

/**
 * Whether one more file may be stored for a card. `currentCount` is how many collage items the card
 * already has. `contentType` is matched exactly (no parameters), because the presigned URL pins it.
 */
export function checkUpload(input: { contentType: string; bytes: number; currentCount: number }): UploadCheck {
  const { contentType, bytes, currentCount } = input;
  if (!Object.hasOwn(EXT_BY_TYPE, contentType)) return { ok: false, reason: "type" };
  if (!Number.isSafeInteger(bytes) || bytes < 0) return { ok: false, reason: "size" };
  if (bytes === 0) return { ok: false, reason: "empty" };
  if (bytes > assetPolicy.maxBytes) return { ok: false, reason: "too-large" };
  if (currentCount >= assetPolicy.maxItemsPerCard) return { ok: false, reason: "too-many" };
  return { ok: true, ext: EXT_BY_TYPE[contentType as AssetContentType] };
}

declare const assetKeyBrand: unique symbol;
/** `cards/<card uuid>/<uuid v4>.<jpg|png|gif|webp>`, lower case. Only `parseAssetKey` and `newAssetKey` make one. */
export type AssetKey = string & { readonly [assetKeyBrand]: true };

const KEY = new RegExp(`^cards/(${UUID_V4})/(${UUID_V4})\\.(jpg|png|gif|webp)$`);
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
  if (!Object.hasOwn(EXT_BY_TYPE, contentType)) throw new Error(`content type not allowed: ${contentType}`);
  return `cards/${cardId}/${crypto.randomUUID()}.${EXT_BY_TYPE[contentType as AssetContentType]}` as AssetKey;
}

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
