"use client";
import { assetPolicy, checkUpload, countVideos, mediaKindOf } from "@hbm/spec";
import { useEffect, useRef, useState, type Dispatch } from "react";
import type { Action, CollageReward } from "./draft";
import { MAX_CLIP_SECONDS, MAX_SOURCE_MB, MAX_SOURCE_MINUTES, isClip, prepareClip } from "./clips";
import { type Cut, clipCounter, makingText } from "./clipTrim";
import { MAX_LONG_SIDE, MAX_MB, prepareImage } from "./images";
import { type Look, lookOf, looksSame } from "./samePicture";
import { TrimPanel } from "./TrimPanel";
import { refusalMessage, uploadMedia } from "./uploads";

/** The whole loop in three beats, shown wherever the buyer meets the collage with nothing in it yet. */
export function MediaBeats() {
  const beats = [`Add photos and clips, and pick the best moment of a video, up to ${MAX_CLIP_SECONDS} seconds.`, "They play the party.", "It all unlocks at the end, and they can keep it."];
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

/**
 * A file on its way up, or the reason it did not make it. It leaves the list when it is in the collage or dismissed.
 * `making` is 0 to 1 while a video is cut and shrunk, and `note` is something to read about a file that did go in.
 */
type Transfer = { id: number; name: string; progress: number; stage?: "choosing" | "making"; making?: number; error?: string; note?: string };

/** A video waiting for the buyer to choose its part, and the way to hand the choice back. */
type Pending = { id: number; file: File; duration: number; counter: string; resolve: (cut: Cut | null) => void };

/**
 * Pick, shrink, upload, describe and arrange the collage's photos and clips. It needs a saved card, so the builder only shows it with one. Each file goes straight to the bucket, and only
 * then is its path added to the draft, so the card never names a file that is not there. A photo is shrunk first. A video opens the trim panel, and only the part the buyer chose is cut,
 * shrunk and uploaded (see `clips.ts`). Files go one after another, which keeps the count `checkUpload` sees honest. `onRemove` is told which file to delete after the next save.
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
  const [pending, setPending] = useState<Pending | null>(null);
  const busy = pending !== null || transfers.some((t) => t.error === undefined && t.note === undefined);
  useEffect(() => onBusy(busy), [busy, onBusy]);
  const aborts = useRef(new Map<number, AbortController>());
  const waiting = useRef<Pending | null>(null);
  waiting.current = pending;
  // leaving the page stops whatever is being made, and a panel left open counts as cancelled
  useEffect(() => {
    const running = aborts.current;
    return () => {
      for (const controller of running.values()) controller.abort();
      waiting.current?.resolve(null);
    };
  }, []);

  const latest = useRef(items);
  latest.current = items;
  const nextId = useRef(0);

  const looks = useRef(new Map<string, Look>()); // by `src`, so a photo is read back from the bucket once at most
  const lookAt = async (src: string): Promise<Look> => {
    const known = looks.current.get(src);
    if (known) return known;
    const look = await fetch(src).then((res) => (res.ok ? res.blob() : null)).then((blob) => (blob ? lookOf(blob, mediaKindOf(src)) : []), () => []);
    if (look.length > 0) looks.current.set(src, look);
    return look;
  };

  const patch = (id: number, change: Partial<Transfer> | null) => setTransfers((all) => (change ? all.map((t) => (t.id === id ? { ...t, ...change } : t)) : all.filter((t) => t.id !== id)));

  async function addFiles(files: File[]) {
    const batch = files.map((file) => ({ file, id: nextId.current++ }));
    setTransfers((all) => [...all, ...batch.map(({ file, id }) => ({ id, name: file.name, progress: 0 }))]);
    let count = latest.current.length;
    let videoCount = countVideos(latest.current);
    const onCard = latest.current.map((item) => item.src);
    const videos = batch.filter((b) => isClip(b.file)).length;
    let videoIndex = 0;
    for (const { file, id } of batch) {
      let prepared;
      if (isClip(file) && videoCount >= assetPolicy.maxVideosPerCard) {
        patch(id, { error: refusalMessage["too-many-videos"] }); // said now, and not after the buyer has cut it
        continue;
      }
      if (isClip(file)) {
        const counter = clipCounter(videoIndex++, videos);
        const controller = new AbortController();
        aborts.current.set(id, controller);
        prepared = await prepareClip(file, {
          choose: (duration) => {
            patch(id, { stage: "choosing" });
            return new Promise<Cut | null>((resolve) => setPending({ id, file, duration, counter, resolve: (cut) => (setPending(null), resolve(cut)) }));
          },
          onMaking: (making) => patch(id, { stage: "making", making }),
          signal: controller.signal,
        });
        aborts.current.delete(id);
        patch(id, { stage: undefined });
      } else {
        prepared = await prepareImage(file);
      }
      if (!prepared.ok) {
        patch(id, "canceled" in prepared ? null : { error: prepared.message });
        continue;
      }
      const check = checkUpload({ contentType: prepared.contentType, bytes: prepared.blob.size, currentCount: count, currentVideos: videoCount });
      if (!check.ok) {
        patch(id, { error: refusalMessage[check.reason] });
        continue;
      }
      const kind = isClip(file) ? "video" : "image";
      const look = await lookOf(prepared.blob, kind);
      const others = await Promise.all(onCard.filter((src) => mediaKindOf(src) === kind).map(lookAt));
      if (others.some((other) => looksSame(look, other))) {
        patch(id, { error: `This ${kind === "video" ? "clip" : "photo"} is already on the card.` });
        continue;
      }
      const outcome = await uploadMedia(cardId, prepared.blob, prepared.contentType, (progress) => patch(id, { progress }));
      if (!outcome.ok) {
        patch(id, { error: outcome.message });
        continue;
      }
      count += 1;
      if (isClip(file)) videoCount += 1;
      onCard.push(outcome.src);
      looks.current.set(outcome.src, look);
      dispatch({ type: "addPhoto", src: outcome.src });
      patch(id, prepared.notice === undefined ? null : { progress: 1, note: prepared.notice });
    }
  }

  const full = items.length >= assetPolicy.maxItemsPerCard;
  const listed = transfers.filter((t) => t.stage !== "choosing"); // the trim panel is the row for a video being chosen
  return (
    <div className="collage-editor">
      {items.length === 0 && <MediaBeats />}
      <label className={`btn btn-pink file-pick${items.length === 0 ? " btn-big" : ""}${busy || full ? " is-disabled" : ""}`}>
        Add photos &amp; clips
        <input
          id="collage-add"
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
        {items.length}/{assetPolicy.maxItemsPerCard} photos and clips, at most {assetPolicy.maxVideosPerCard} of them videos. Photos: JPEG, PNG and WebP are shrunk to {MAX_LONG_SIDE} px, and GIFs up to {MAX_MB} MB keep their animation. Videos: MP4, MOV or WebM, up to {MAX_SOURCE_MINUTES} minute and{" "}
        {MAX_SOURCE_MB} MB. You pick up to {MAX_CLIP_SECONDS} seconds of it, and only that part is uploaded.
      </p>

      {pending !== null && <TrimPanel key={pending.id} file={pending.file} duration={pending.duration} counter={pending.counter} onUse={pending.resolve} onCancel={() => pending.resolve(null)} />}

      {listed.length > 0 && (
        <ul className="transfers" aria-live="polite">
          {listed.map((t) => (
            <li key={t.id} className={t.error ? "transfer failed" : t.note ? "transfer noted" : t.stage === "making" ? "transfer making" : "transfer"}>
              <span className="transfer-name">{t.name}</span>
              {t.error || t.note ? (
                <>
                  {t.error ? (
                    <span className="field-error" role="alert">
                      {t.error}
                    </span>
                  ) : (
                    <span className="note">{t.note}</span>
                  )}
                  <button type="button" className="btn" onClick={() => patch(t.id, null)}>
                    Dismiss
                  </button>
                </>
              ) : t.stage === "making" ? (
                <>
                  <span className="note">{makingText(t.making ?? 0)}</span>
                  <progress max={1} value={t.making ?? 0} aria-label={`Making ${t.name}`} />
                  <button type="button" className="btn" onClick={() => aborts.current.get(t.id)?.abort()}>
                    Cancel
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
