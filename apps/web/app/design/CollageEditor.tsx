"use client";
import { assetPolicy, checkUpload } from "@hbm/spec";
import { useEffect, useRef, useState, type Dispatch } from "react";
import type { Action, CollageReward } from "./draft";
import { MAX_LONG_SIDE, MAX_MB, prepareImage } from "./images";
import { refusalMessage, uploadPhoto } from "./uploads";

/** A file on its way up, or the reason it did not make it. It leaves the list when it is in the collage or dismissed. */
type Transfer = { id: number; name: string; progress: number; error?: string };

/**
 * Pick, shrink, upload, describe and arrange the collage's photos. It needs a saved card, so the builder only shows it with one. Each file goes straight to the bucket, and only
 * then is its path added to the draft, so the card never names a photo that is not there. Files go one after
 * another, which keeps the count `checkUpload` sees honest. `onRemove` is told which photo to delete after the next save.
 */
export function CollageEditor({
  cardId,
  reward,
  dispatch,
  onRemove,
  onBusy,
}: {
  cardId: string;
  reward: CollageReward;
  dispatch: Dispatch<Action>;
  onRemove: (src: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { items } = reward;
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const busy = transfers.some((t) => t.error === undefined);
  useEffect(() => onBusy(busy), [busy, onBusy]);

  const itemCount = useRef(items.length);
  itemCount.current = items.length;
  const nextId = useRef(0);

  const patch = (id: number, change: Partial<Transfer> | null) => setTransfers((all) => (change ? all.map((t) => (t.id === id ? { ...t, ...change } : t)) : all.filter((t) => t.id !== id)));

  async function addFiles(files: File[]) {
    const batch = files.map((file) => ({ file, id: nextId.current++ }));
    setTransfers((all) => [...all, ...batch.map(({ file, id }) => ({ id, name: file.name, progress: 0 }))]);
    let count = itemCount.current;
    for (const { file, id } of batch) {
      const prepared = await prepareImage(file);
      if (!prepared.ok) {
        patch(id, { error: prepared.message });
        continue;
      }
      const check = checkUpload({ contentType: prepared.contentType, bytes: prepared.blob.size, currentCount: count });
      if (!check.ok) {
        patch(id, { error: refusalMessage[check.reason] });
        continue;
      }
      const outcome = await uploadPhoto(cardId, prepared.blob, prepared.contentType, (progress) => patch(id, { progress }));
      if (!outcome.ok) {
        patch(id, { error: outcome.message });
        continue;
      }
      count += 1;
      dispatch({ type: "addPhoto", src: outcome.src });
      patch(id, null);
    }
  }

  const full = items.length >= assetPolicy.maxItemsPerCard;
  return (
    <div className="collage-editor">
      <label className={`btn btn-pink file-pick${busy || full ? " is-disabled" : ""}`}>
        Add photos
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy || full}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // so picking the same file again fires `change` again
            void addFiles(files);
          }}
        />
      </label>
      <p className="note">
        {items.length}/{assetPolicy.maxItemsPerCard} photos. JPEG, PNG and WebP are shrunk to {MAX_LONG_SIDE} px. GIFs up to {MAX_MB} MB keep their animation.
      </p>

      {transfers.length > 0 && (
        <ul className="transfers" aria-live="polite">
          {transfers.map((t) => (
            <li key={t.id} className={t.error ? "transfer failed" : "transfer"}>
              <span className="transfer-name">{t.name}</span>
              {t.error ? (
                <>
                  <span className="field-error" role="alert">
                    {t.error}
                  </span>
                  <button type="button" className="btn" onClick={() => patch(t.id, null)}>
                    Dismiss
                  </button>
                </>
              ) : (
                <progress max={1} value={t.progress} aria-label={`Uploading ${t.name}`} />
              )}
            </li>
          ))}
        </ul>
      )}

      {items.length === 0 && <p className="note">Add at least one photo. Until then the preview keeps your last complete card.</p>}

      <ol className="photos">
        {items.map((item, i) => (
          <li key={item.src} className="photo">
            <img className="photo-thumb" src={item.src} alt="" width={96} height={96} />
            <div className="photo-fields">
              <div className="field">
                <label htmlFor={`photo-alt-${i}`}>Description of photo {i + 1}</label>
                <input id={`photo-alt-${i}`} type="text" autoComplete="off" maxLength={200} value={item.alt} onChange={(e) => dispatch({ type: "photoAlt", src: item.src, alt: e.target.value })} />
              </div>
              <div className="photo-actions">
                <label className="photo-wide">
                  <input type="checkbox" checked={item.wide === true} onChange={(e) => dispatch({ type: "photoWide", src: item.src, wide: e.target.checked })} /> Wide
                </label>
                <button type="button" className="btn" disabled={i === 0} aria-label={`Move photo ${i + 1} up`} onClick={() => dispatch({ type: "movePhoto", src: item.src, by: -1 })}>
                  Up
                </button>
                <button type="button" className="btn" disabled={i === items.length - 1} aria-label={`Move photo ${i + 1} down`} onClick={() => dispatch({ type: "movePhoto", src: item.src, by: 1 })}>
                  Down
                </button>
                <button
                  type="button"
                  className="btn"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => {
                    dispatch({ type: "removePhoto", src: item.src });
                    onRemove(item.src);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
