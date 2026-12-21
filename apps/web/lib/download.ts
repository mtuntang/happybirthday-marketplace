// What a recipient takes home: the names of the files they save, and the order they are in. Pure.
import { parseAssetPath, type AssetKey, type CardSpec } from "@hbm/spec";

export type DownloadItem = { key: AssetKey; /** `01.jpg`: its place in the collage, and its extension. */ entry: string };

/** The recipient's name as one lower-case ASCII word-run for a file name, or "" when nothing is left of it. */
export const fileSafe = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 30);

/** The collage's files in order, named `01.jpg`, `02.mp4` and so on. A letter has no files, so it gives none. */
export function downloadItems(spec: CardSpec): DownloadItem[] {
  if (spec.reward.kind !== "collage") return [];
  const pad = Math.max(2, String(spec.reward.items.length).length);
  return spec.reward.items.flatMap((item, i) => {
    const key = parseAssetPath(item.src);
    return key === null ? [] : [{ key, entry: `${String(i + 1).padStart(pad, "0")}.${key.slice(key.lastIndexOf(".") + 1)}` }];
  });
}

/** The zip's file name: `maya-pixel-party.zip`. */
export const zipName = (spec: CardSpec): string => [fileSafe(spec.recipient.name), "pixel-party"].filter(Boolean).join("-") + ".zip";

/** The name one saved file gets: `maya-02.mp4`. A key the card no longer shows keeps its own file name. */
export function saveName(spec: CardSpec, key: AssetKey): string {
  const item = downloadItems(spec).find((i) => i.key === key);
  if (item === undefined) return key.split("/")[2] as string;
  return [fileSafe(spec.recipient.name), item.entry].filter(Boolean).join("-");
}
