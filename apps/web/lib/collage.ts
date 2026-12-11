// What a card's collage points at in the bucket. Pure, so the server and the builder share one reading.
import { cardPrefix, parseAssetPath, type AssetKey, type CardSpec } from "@hbm/spec";

export type AssetProblem = { path: string; message: string };

/** The bucket keys a spec's collage items point at, in order. A letter has none. Items passed the schema, so every `src` parses. */
export function collageKeys(spec: CardSpec): AssetKey[] {
  if (spec.reward.kind !== "collage") return [];
  return spec.reward.items.flatMap((item) => parseAssetPath(item.src) ?? []);
}

/**
 * Items whose image may not be in this card's collage: it belongs to a different card, or an earlier item already
 * shows it. `cardId` is null for a card that does not exist yet, which owns nothing, so every collage item is foreign.
 * The schema only knows the `src` is some card's, and not that each is used once. The builder keys its list by `src`,
 * so a repeat would break it, and a repeated photo is a mistake to tell the caller about, not to fix quietly.
 */
export function collageKeyProblems(cardId: string | null, spec: CardSpec): AssetProblem[] {
  if (spec.reward.kind !== "collage") return [];
  const prefix = cardId === null ? null : cardPrefix(cardId);
  const seen = new Set<AssetKey>();
  return spec.reward.items.flatMap((item, i): AssetProblem[] => {
    const path = `reward.items.${i}.src`;
    const key = parseAssetPath(item.src);
    if (key === null || prefix === null || !key.startsWith(prefix)) return [{ path, message: "this photo belongs to another card" }];
    if (seen.has(key)) return [{ path, message: "this photo is already in the collage" }];
    seen.add(key);
    return [];
  });
}
