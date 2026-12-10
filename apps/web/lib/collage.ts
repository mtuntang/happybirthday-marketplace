// What a card's collage points at in the bucket. Pure, so the server and the builder share one reading.
import { cardPrefix, parseAssetPath, type AssetKey, type CardSpec } from "@hbm/spec";

export type AssetProblem = { path: string; message: string };

/** The bucket keys a spec's collage items point at, in order. A letter has none. Items passed the schema, so every `src` parses. */
export function collageKeys(spec: CardSpec): AssetKey[] {
  if (spec.reward.kind !== "collage") return [];
  return spec.reward.items.flatMap((item) => parseAssetPath(item.src) ?? []);
}

/**
 * Items whose image belongs to a different card. `cardId` is null for a card that does not exist yet,
 * which owns nothing, so every collage item is foreign. The schema only knows the `src` is some card's.
 */
export function foreignAssets(cardId: string | null, spec: CardSpec): AssetProblem[] {
  if (spec.reward.kind !== "collage") return [];
  const prefix = cardId === null ? null : cardPrefix(cardId);
  return spec.reward.items.flatMap((item, i) => {
    const key = parseAssetPath(item.src);
    return key !== null && prefix !== null && key.startsWith(prefix) ? [] : [{ path: `reward.items.${i}.src`, message: "this photo belongs to another card" }];
  });
}
