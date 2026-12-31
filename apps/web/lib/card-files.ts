import { cardPrefix } from "@hbm/spec";
import type { Storage } from "@hbm/storage";

/**
 * Delete every file a card has in the bucket, and say how many went. Deleting a draft, the cleanup of old photos and the
 * sweep of files whose card is gone all call this, so a new kind of stored file is added here once and goes with the card.
 */
export const deleteCardFiles = (storage: Pick<Storage, "deleteAssets">, cardId: string): Promise<number> => storage.deleteAssets(cardPrefix(cardId));
