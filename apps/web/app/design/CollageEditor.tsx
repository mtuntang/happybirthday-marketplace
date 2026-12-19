"use client";
import { assetPolicy, checkUpload, mediaKindOf } from "@hbm/spec";
import { useEffect, useRef, useState, type Dispatch } from "react";
import type { Action, CollageReward } from "./draft";
import { MAX_CLIP_MB, MAX_CLIP_SECONDS, isClip, prepareClip } from "./clips";
import { MAX_LONG_SIDE, MAX_MB, prepareImage } from "./images";
import { refusalMessage, uploadMedia } from "./uploads";

/** The whole loop in three beats, shown wherever the buyer meets the collage with nothing in it yet. */
export function MediaBeats() {
  const beats = [`Add photos and clips up to ${MAX_CLIP_SECONDS} seconds long.`, "They play the party.", "It all unlocks at the end, and they can keep it."];
  return (
    <div className="media-intro">
      <h3 className="media-intro-title">Hide photos and short clips behind the party</h3>
      <ol className="beats">
        {beats.map((text, i) => (
          <li key={text}>
            <span className="beat-n" aria-hidden="true">
              {i + 1}
            </span>
            {text}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A file on its way up, or the reason it did not make it. It leaves the list when it is in the collage or dismissed. */
type Transfer = { id: number; name: string; progress: number; error?: string };

/**
 * Pick, shrink, upload, describe and arrange the collage's photos and clips. It needs a saved card, so the builder only shows it with one. Each file goes straight to the bucket, and only
 * then is its path added to the draft, so the card never names a file that is not there. A photo is shrunk first. A clip goes up as it is, once the browser has played it and measured it. Files go one after
 * another, which keeps the count `checkUpload` sees honest. `onRemove` is told which file to delete after the next save.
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
      const prepared = await (isClip(file) ? prepareClip(file) : prepareImage(file));
      if (!prepared.ok) {
        patch(id, { error: prepared.message });
        continue;
      }
      const check = checkUpload({ contentType: prepared.contentType, bytes: prepared.blob.size, currentCount: count });
      if (!check.ok) {
        patch(id, { error: refusalMessage[check.reason] });
        continue;
      }
      const outcome = await uploadMedia(cardId, prepared.blob, prepared.contentType, (progress) => patch(id, { progress }));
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
      {items.length === 0 && <MediaBeats />}
      <label className={`btn btn-pink file-pick${items.length === 0 ? " btn-big" : ""}${busy || full ? " is-disabled" : ""}`}>
        Add photos &amp; clips
        <input
          type="file"
          accept="image/*,video/*"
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
        {items.length}/{assetPolicy.maxItemsPerCard} photos and clips. Photos: JPEG, PNG and WebP are shrunk to {MAX_LONG_SIDE} px, and GIFs up to {MAX_MB} MB keep their animation. Clips: MP4, WebM or MOV, up to {MAX_CLIP_SECONDS} seconds and {MAX_CLIP_MB} MB.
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

      {items.length === 0 && <p className="note">Until the first one is in, the preview keeps your last complete card.</p>}

      <ol className="photos">
        {items.map((item, i) => {
          const noun = mediaKindOf(item.src) === "video" ? "clip" : "photo";
          return (
            <li key={item.src} className="photo">
              {noun === "clip" ? (
                <span className="photo-thumb clip-thumb">
                  {/* `#t=0.1` asks for a frame past the black first one, with no play of its own */}
                  <video src={`${item.src}#t=0.1`} muted playsInline preload="metadata" width={96} height={96} />
                  <span className="play-badge" aria-hidden="true" />
                </span>
              ) : (
                <img className="photo-thumb" src={item.src} alt="" width={96} height={96} />
              )}
              <div className="photo-fields">
                <div className="field">
                  <label htmlFor={`photo-alt-${i}`}>Description of {noun} {i + 1}</label>
                  <input id={`photo-alt-${i}`} type="text" autoComplete="off" maxLength={200} value={item.alt} onChange={(e) => dispatch({ type: "photoAlt", src: item.src, alt: e.target.value })} />
                </div>
                <div className="photo-actions">
                  <label className="photo-wide">
                    <input type="checkbox" checked={item.wide === true} onChange={(e) => dispatch({ type: "photoWide", src: item.src, wide: e.target.checked })} /> Wide
                  </label>
                  <button type="button" className="btn" disabled={i === 0} aria-label={`Move ${noun} ${i + 1} up`} onClick={() => dispatch({ type: "movePhoto", src: item.src, by: -1 })}>
                    Up
                  </button>
                  <button type="button" className="btn" disabled={i === items.length - 1} aria-label={`Move ${noun} ${i + 1} down`} onClick={() => dispatch({ type: "movePhoto", src: item.src, by: 1 })}>
                    Down
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Remove ${noun} ${i + 1}`}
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
          );
        })}
      </ol>
    </div>
  );
}
