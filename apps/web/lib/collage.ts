// What a card's collage points at in the bucket. Pure, so the server and the builder share one reading.
import { assetPolicy, cardPrefix, mediaKindOf, parseAssetPath, type AssetKey, type CardSpec } from "@hbm/spec";

export type AssetProblem = { path: string; message: string };

/**
 * Items whose image may not be in this card's collage: it belongs to a different card, an earlier item already
 * shows it, or it is one video too many. `cardId` is null for a card that does not exist yet, which owns nothing, so every collage item is foreign.
 * The schema only knows the `src` is some card's, and not that each is used once. The builder keys its list by `src`,
 * so a repeat would break it, and a repeated photo is a mistake to tell the caller about, not to fix quietly.
 */
export function collageKeyProblems(cardId: string | null, spec: CardSpec): AssetProblem[] {
  if (spec.reward.kind !== "collage") return [];
  const prefix = cardId === null ? null : cardPrefix(cardId);
  const seen = new Set<AssetKey>();
  let videos = 0;
  return spec.reward.items.flatMap((item, i): AssetProblem[] => {
    const path = `reward.items.${i}.src`;
    const key = parseAssetPath(item.src);
    if (key === null || prefix === null || !key.startsWith(prefix)) return [{ path, message: "this photo belongs to another card" }];
    if (seen.has(key)) return [{ path, message: "this photo is already in the collage" }];
    seen.add(key);
    if (mediaKindOf(key) === "video" && ++videos > assetPolicy.maxVideosPerCard) return [{ path, message: `a card holds at most ${assetPolicy.maxVideosPerCard} videos` }];
    return [];
  });
}
