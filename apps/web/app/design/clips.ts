// Getting a picked clip ready to upload. The browser cuts the part the buyer chose, shrinks it and writes a small MP4 with no
// metadata (`clipConvert.ts`), so a phone video of a minute can go in. When it cannot, a clip that fits the card goes up as it is.
// `planClip` and `isClip` are pure and run under `bun test`. `probeClip` and `prepareClip` are the browser half.
import { assetPolicy, type AssetContentType } from "@hbm/spec";
import { canCutClips, convertClip, copyWithoutTags } from "./clipConvert";
import { type Cut, fallbackPlan, sourceLengthProblem, sourceSizeProblem } from "./clipTrim";
import type { Prepared } from "./images";

const MB = 1024 * 1024;
const { maxBytes, maxSeconds } = assetPolicy.limits.video;
export const MAX_CLIP_MB = maxBytes / MB;
export const MAX_CLIP_SECONDS = maxSeconds;
export const MAX_SOURCE_MB = assetPolicy.limits.video.sourceMaxBytes / MB;
export const MAX_SOURCE_MINUTES = assetPolicy.limits.video.sourceMaxSeconds / 60;

type ClipType = Extract<AssetContentType, `video/${string}`>;
const BY_EXT: Record<string, ClipType> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

const extOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();

/** Whether a picked file is meant as a clip: a video type, or, when the browser gives no type, a clip's extension. */
export const isClip = (file: { type: string; name: string }): boolean => file.type.startsWith("video/") || (file.type === "" && Object.hasOwn(BY_EXT, extOf(file.name)));

export type ClipPlan = { kind: "keep"; contentType: ClipType } | { kind: "refuse"; message: string };

/** What to do with a picked video, from its type and size alone: read it, or refuse it. */
export function planClip(file: { type: string; name: string; size: number }): ClipPlan {
  const contentType = file.type === "" ? BY_EXT[extOf(file.name)] : (Object.values(BY_EXT) as string[]).includes(file.type) ? (file.type as ClipType) : undefined;
  if (contentType === undefined) return { kind: "refuse", message: "Only MP4, WebM and MOV clips can be added." };
  const tooBig = sourceSizeProblem(file.size);
  if (tooBig !== null) return { kind: "refuse", message: tooBig };
  return { kind: "keep", contentType };
}

export const CANNOT_PLAY = "This video can't be played in this browser.";

export type Probe = { ok: true; duration: number } | { ok: false; message: string };

/**
 * Load `file` in a <video> and read its length. Only a video the buyer's own browser can play is accepted, so a codec it cannot read
 * (some iPhone HEVC files on a PC) is caught here, and the preview in the trim panel is guaranteed to show something.
 */
export function probeClip(file: Blob): Promise<Probe> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (result: Probe) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, message: CANNOT_PLAY }), 10_000);
    video.preload = "auto";
    video.muted = true;
    video.onerror = () => finish({ ok: false, message: CANNOT_PLAY });
    // Not `loadeddata`: an iPhone may load no frame of a picked file until it plays (https://bugs.webkit.org/show_bug.cgi?id=270772).
    video.onloadedmetadata = () => finish(video.videoWidth === 0 || !Number.isFinite(video.duration) ? { ok: false, message: CANNOT_PLAY } : { ok: true, duration: video.duration });
    video.src = url;
  });
}

export type ClipResult = Prepared | { ok: false; canceled: true };

/** What the picker and the editor hand to `prepareClip`. */
export type ClipHooks = {
  /** Shows the trim panel for a video of `duration` seconds and resolves with the part chosen, or null when the buyer cancels. */
  choose: (duration: number) => Promise<Cut | null>;
  /** 0 to 1 while the clip is being made. */
  onMaking: (fraction: number) => void;
  /** Abort to stop making the clip. */
  signal: AbortSignal;
};

const KEPT_WHOLE = "This browser can't cut videos, so the whole clip was added.";

/** Keep the file as it is, with its metadata removed when it can be rewritten without re-encoding. */
async function keepAsIs(file: File, contentType: ClipType, notice?: string): Promise<Prepared> {
  const stripped = await copyWithoutTags(file, contentType === "video/webm").catch(() => null);
  const rewrittenType: ClipType = contentType === "video/webm" ? "video/webm" : "video/mp4"; // an MP4 or MOV is rewritten as MP4
  return stripped === null ? { ok: true, blob: file, contentType, notice } : { ok: true, blob: stripped, contentType: rewrittenType, notice };
}

/**
 * Turn a picked video into the file to upload. The buyer picks the moment in the trim panel (`hooks.choose`), the browser cuts and
 * converts it, and that small MP4 is what goes up. If the browser cannot, a clip of 15 s and 25 MB or less goes up as it is and
 * anything else is told what to do.
 */
export async function prepareClip(file: File, hooks: ClipHooks): Promise<ClipResult> {
  const plan = planClip(file);
  if (plan.kind === "refuse") return { ok: false, message: plan.message };
  const probe = await probeClip(file);
  if (!probe.ok) return probe;
  const { duration } = probe;
  const tooLong = sourceLengthProblem(duration);
  if (tooLong !== null) return { ok: false, message: tooLong };

  const fallback = fallbackPlan(file, duration);
  if (!canCutClips()) return fallback.kind === "keep" ? keepAsIs(file, plan.contentType) : { ok: false, message: fallback.message };

  const cut = await hooks.choose(duration);
  if (cut === null || hooks.signal.aborted) return { ok: false, canceled: true };

  hooks.onMaking(0);
  const made = await convertClip(file, duration, cut, hooks.onMaking, hooks.signal);
  if (made.ok) return { ok: true, blob: made.blob, contentType: "video/mp4" };
  if (made.reason === "canceled") return { ok: false, canceled: true };
  if (fallback.kind === "refuse") return { ok: false, message: fallback.message };
  return keepAsIs(file, plan.contentType, cut.length < duration - 0.1 ? KEPT_WHOLE : undefined);
}
