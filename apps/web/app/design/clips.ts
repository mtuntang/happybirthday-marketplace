// Getting a picked clip ready to upload. A clip is stored as it is: no transcoding, so what the buyer picked is what
// the recipient gets to keep. `planClip` is pure and runs under `bun test`. `probeClip` is the browser half.
import { assetPolicy, type AssetContentType } from "@hbm/spec";
import type { Prepared } from "./images";

const MB = 1024 * 1024;
const { maxBytes, maxSeconds } = assetPolicy.limits.video;
export const MAX_CLIP_MB = maxBytes / MB;
export const MAX_CLIP_SECONDS = maxSeconds;

type ClipType = Extract<AssetContentType, `video/${string}`>;
const BY_EXT: Record<string, ClipType> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

const extOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();

/** Whether a picked file is meant as a clip: a video type, or, when the browser gives no type, a clip's extension. */
export const isClip = (file: { type: string; name: string }): boolean => file.type.startsWith("video/") || (file.type === "" && Object.hasOwn(BY_EXT, extOf(file.name)));

export type ClipPlan = { kind: "keep"; contentType: ClipType } | { kind: "refuse"; message: string };

/** What to do with a picked clip, from its type and size alone. */
export function planClip(file: { type: string; name: string; size: number }): ClipPlan {
  const contentType = file.type === "" ? BY_EXT[extOf(file.name)] : (Object.values(BY_EXT) as string[]).includes(file.type) ? (file.type as ClipType) : undefined;
  if (contentType === undefined) return { kind: "refuse", message: "Only MP4, WebM and MOV clips can be added." };
  if (file.size > maxBytes) return { kind: "refuse", message: `This clip is over ${MAX_CLIP_MB} MB. Trim it or lower its quality first.` };
  return { kind: "keep", contentType };
}

/** The refusal for a clip of `seconds`, or null when it fits. */
export const clipLengthProblem = (seconds: number): string | null => (seconds <= maxSeconds + 0.05 ? null : `Trim it to ${maxSeconds} seconds first.`);

export const CANNOT_PLAY = "This video can't be played in this browser.";

/**
 * Load `file` in a <video> and read its length. Resolves with the refusal to show, or null when it plays and fits.
 * Only a clip the buyer's own browser can decode is accepted, so a codec it cannot read (some iPhone HEVC
 * files on a PC) is caught here and not by the recipient.
 */
export function probeClip(file: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (problem: string | null) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(problem);
    };
    const timer = setTimeout(() => finish(CANNOT_PLAY), 10_000);
    video.preload = "auto";
    video.muted = true;
    video.onerror = () => finish(CANNOT_PLAY);
    video.onloadeddata = () => finish(video.videoWidth === 0 || !Number.isFinite(video.duration) ? CANNOT_PLAY : clipLengthProblem(video.duration));
    video.src = url;
  });
}

/** A clip passes through as it is, once it is known to be allowed, to play here, and short enough. */
export async function prepareClip(file: File): Promise<Prepared> {
  const plan = planClip(file);
  if (plan.kind === "refuse") return { ok: false, message: plan.message };
  const problem = await probeClip(file);
  return problem === null ? { ok: true, blob: file, contentType: plan.contentType } : { ok: false, message: problem };
}
