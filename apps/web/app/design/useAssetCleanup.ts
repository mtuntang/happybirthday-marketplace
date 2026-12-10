"use client";
import type { CardSpec } from "@hbm/spec";
import { useCallback, useEffect, useRef, useState } from "react";
import { discardPhoto } from "./uploads";

/** The photo paths the saved card shows. `savedBody` is the JSON of a spec that passed validation. */
const shownBy = (savedBody: string | null): Set<string> => {
  const spec = savedBody ? (JSON.parse(savedBody) as CardSpec) : null;
  return new Set(spec?.reward.kind === "collage" ? spec.reward.items.map((i) => i.src) : []);
};

/**
 * Deletes photos the buyer took out of the collage, but only once the saved card no longer shows them. Deleting
 * on the click would leave a live card with a hole if the tab closed before the autosave. `discard(src)` queues
 * a photo, and each time the saved card changes the ones it no longer shows are deleted. A failed delete stays
 * queued. Anything still queued when the page closes is left in the bucket, which a later cleanup job must sweep.
 */
export function useAssetCleanup(cardId: string | null, savedBody: string | null) {
  const queued = useRef(new Set<string>());
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (!cardId || queued.current.size === 0) return;
    const shown = shownBy(savedBody);
    for (const src of [...queued.current]) {
      if (shown.has(src)) continue;
      void discardPhoto(cardId, src).then((outcome) => outcome === "gone" && queued.current.delete(src));
    }
  }, [cardId, savedBody, asked]);

  return useCallback((src: string) => {
    queued.current.add(src);
    setAsked((n) => n + 1);
  }, []);
}
