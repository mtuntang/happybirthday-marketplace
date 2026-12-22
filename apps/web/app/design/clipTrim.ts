// The rules for cutting a picked video down to the moment the buyer shows. Everything here is pure and runs under
// `bun test`. `clipConvert.ts` does the cutting in the browser, and `TrimPanel.tsx` is the screen.
import { assetPolicy } from "@hbm/spec";

const MB = 1024 * 1024;
const { maxBytes, maxSeconds, sourceMaxSeconds, sourceMaxBytes } = assetPolicy.limits.video;

/** The length buttons. The longest is the most a card stores (`maxSeconds`, which a test pins). */
export const LENGTH_PRESETS = [5, 10, 15] as const;
export const RECOMMENDED_LENGTH = 10;
export const NUDGE_SECONDS = 0.5;
/** Phones write 60.03 s for "a minute", so a video this far past the limit still counts as inside it. */
export const SOURCE_TOLERANCE_SECONDS = 0.5;

/** What the stored clip looks like. Small on purpose: storage is the priority. */
export const OUTPUT = { maxShortSide: 720, maxFps: 30, videoBitrate: 2_000_000, audioBitrate: 96_000, audioChannels: 2 } as const;
/** A clip this small that is already in the right codecs is copied, not re-encoded. */
export const COPY_MAX_BYTES = 4 * MB;

/** The part of the video that is kept, in seconds. */
export type Window = { start: number; length: number };

const tenths = (n: number) => Math.round(n * 10) / 10;
const floorTenths = (n: number) => Math.floor(n * 10 + 1e-6) / 10;

/** The seconds of a video the buyer can use: its length to a tenth, rounded down so the window never runs past the last frame. */
export const usableSeconds = (duration: number): number => floorTenths(duration);

/** `window` made to fit a video of `duration`: no longer than the video or the card's limit, and starting no earlier than 0 or later than the room left. */
export function clampWindow(duration: number, window: Window): Window {
  const usable = usableSeconds(duration);
  const length = Math.min(tenths(window.length), usable, maxSeconds);
  return { start: tenths(Math.min(Math.max(window.start, 0), Math.max(usable - length, 0))), length };
}

/** Where a fresh pick starts: the first 10 seconds, or the whole clip when it is shorter. */
export const initialWindow = (duration: number): Window => clampWindow(duration, { start: 0, length: RECOMMENDED_LENGTH });

/** A new length, keeping the start where the video has room for it and sliding it back when it has not. */
export const withLength = (duration: number, window: Window, length: number): Window => clampWindow(duration, { start: window.start, length });

/** A new start, kept inside the video. */
export const withStart = (duration: number, window: Window, start: number): Window => clampWindow(duration, { start, length: window.length });

/** Half a second earlier (`-1`) or later (`1`). The start stops at both ends. */
export const nudge = (duration: number, window: Window, direction: -1 | 1): Window => withStart(duration, window, window.start + direction * NUDGE_SECONDS);

/** The start that puts the middle of the window under a tap `fraction` (0 to 1) of the way along the strip. */
export const startAtFraction = (duration: number, window: Window, fraction: number): Window =>
  withStart(duration, window, Math.min(Math.max(fraction, 0), 1) * usableSeconds(duration) - window.length / 2);

export type LengthChoice = { seconds: number; label: string; recommended: boolean };

/**
 * The length buttons for a video: 5, 10 and 15 s up to its length, and "Whole clip" when it ends in between
 * (a 7 s video offers 5 s and its whole 7 s). A video under 5 s has one choice, so no buttons at all.
 */
export function lengthChoices(duration: number): LengthChoice[] {
  const usable = usableSeconds(duration);
  const choices: LengthChoice[] = LENGTH_PRESETS.filter((s) => s <= usable).map((s) => ({ seconds: s, label: `${s} s`, recommended: s === RECOMMENDED_LENGTH }));
  if (usable <= maxSeconds && !choices.some((c) => c.seconds === usable) && choices.length > 0) choices.push({ seconds: usable, label: "Whole clip", recommended: false });
  return choices;
}

/** Whether the window covers the whole video, which is when a video that is already small may be copied. */
export const isWholeClip = (duration: number, window: Window): boolean => window.start === 0 && window.length >= usableSeconds(duration) - 0.05;

/** `0:12`, `1:05`, and a tenth when there is one (`0:12.5`). */
export function formatTime(seconds: number): string {
  const t = tenths(Math.max(seconds, 0));
  const whole = Math.floor(t);
  const fraction = tenths(t - whole);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}${fraction > 0 ? `.${Math.round(fraction * 10)}` : ""}`;
}

/** `0:12 to 0:22`. */
export const describeWindow = (window: Window): string => `${formatTime(window.start)} to ${formatTime(window.start + window.length)}`;

/** `Clip 2 of 3`, or nothing when only one video was picked. */
export const clipCounter = (index: number, total: number): string => (total > 1 ? `Clip ${index + 1} of ${total}` : "");

/** `Making your clip... 40%`. */
export const makingText = (fraction: number): string => `Making your clip... ${Math.round(Math.min(Math.max(fraction, 0), 1) * 100)}%`;

// ---------------------------------------------------------------- the file

/** The refusal for a picked video that is too big to read at all, or null. The length is checked once it is known. */
export const sourceSizeProblem = (bytes: number): string | null => (bytes > sourceMaxBytes ? `This video is over ${sourceMaxBytes / MB} MB. Trim it on your phone first, then add it.` : null);

/** The refusal for a video longer than a minute, or null. */
export const sourceLengthProblem = (duration: number): string | null =>
  duration > sourceMaxSeconds + SOURCE_TOLERANCE_SECONDS ? `This video is over ${sourceMaxSeconds / 60} minute. Trim it on your phone first, then add it.` : null;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * The size of the stored clip, from the size the viewer sees (rotation already applied). The short side is at most 720,
 * nothing is enlarged, and both sides are even because H.264 in yuv420p needs that.
 */
export function outputSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, OUTPUT.maxShortSide / Math.min(width, height));
  return { width: even(width * scale), height: even(height * scale) };
}

/** The frame rate to ask for, or undefined to keep the source's: only a faster video is slowed down to 30. */
export const outputFrameRate = (sourceFps: number | null): number | undefined => (sourceFps !== null && sourceFps > OUTPUT.maxFps + 0.5 ? OUTPUT.maxFps : undefined);

export type SourceInfo = {
  /** Mediabunny's codec names: `avc` is H.264. */
  videoCodec: string | null;
  audioCodec: string | null;
  /** The size the viewer sees, after rotation. */
  width: number;
  height: number;
  /** Degrees the picture is turned by in the file, 0 when it is stored upright. */
  rotation: number;
  fps: number | null;
  bytes: number;
};

/**
 * `copy` rewrites the file with its metadata removed and no re-encoding. It is for a whole clip that is already
 * H.264 and AAC, upright, at most 720 px on the short side, at most 30 fps and at most 4 MB. Everything else is `convert`.
 */
export function chooseRoute(source: SourceInfo, duration: number, window: Window): "copy" | "convert" {
  const small = Math.min(source.width, source.height) <= OUTPUT.maxShortSide;
  const rightCodecs = source.videoCodec === "avc" && (source.audioCodec === "aac" || source.audioCodec === null);
  const slowEnough = outputFrameRate(source.fps) === undefined;
  return isWholeClip(duration, window) && rightCodecs && small && slowEnough && source.rotation === 0 && source.bytes <= COPY_MAX_BYTES ? "copy" : "convert";
}

/** What to do when the browser cannot cut: a clip that already fits the card goes up as it is, and anything else is told what to do. */
export type Fallback = { kind: "keep" } | { kind: "refuse"; message: string };

export function fallbackPlan(file: { size: number }, duration: number): Fallback {
  if (file.size <= maxBytes && duration <= maxSeconds + 0.05) return { kind: "keep" };
  return { kind: "refuse", message: `This browser can't cut videos. It can add a clip of up to ${maxSeconds} seconds and ${maxBytes / MB} MB as it is. Or try Chrome, Edge or Safari.` };
}
