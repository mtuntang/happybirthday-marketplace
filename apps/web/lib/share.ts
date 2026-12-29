// The pictures a chat app shows for our links. `bun run share-pictures` draws them.
import type { OccasionId } from "@hbm/spec";

export const SHARE_SIZE = { width: 1200, height: 630 };
export const sharePicture = (occasion: OccasionId | "site"): string => `/share/${occasion}.png`;
