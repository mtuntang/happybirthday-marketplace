// The browser half of cutting a clip: reading the picked file, cutting out the chosen part, shrinking it and writing a small MP4.
// Mediabunny does the work through WebCodecs. It is loaded with a dynamic import only once a clip has been picked, and the AAC
// add-on only in a browser with no AAC encoder of its own, so the builder page carries neither. The rules (sizes, bitrates, copy or
// convert) are in `clipTrim.ts`, which `bun test` covers.
import { OUTPUT, type SourceInfo, type Cut, chooseRoute, isWholeClip, outputFrameRate, outputSize, usableSeconds } from "./clipTrim";

type Mediabunny = typeof import("mediabunny");

const loadMediabunny = (): Promise<Mediabunny> => import("mediabunny");

/** Whether this browser has the pieces for cutting a clip at all. Whether it can write H.264 is only known by trying. */
export const canCutClips = (): boolean => typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined";

export type ConvertFailure = "canceled" | "unsupported" | "failed";
export type ConvertResult = { ok: true; blob: Blob; copied: boolean } | { ok: false; reason: ConvertFailure };

const MP4 = "video/mp4";

/**
 * The tags of the output: none. Mediabunny copies the source's tags by default, and an iPhone's include where it was filmed. An
 * empty object leaves the tags out but still stamps the time of the conversion, so `creationTime: null` takes that out too.
 */
const NO_TAGS = { creationTime: null };

function newInput({ Input, BlobSource, ALL_FORMATS }: Mediabunny, file: Blob) {
  // BlobSource reads the File in slices as the demuxer asks, so even a 500 MB video is never held in memory.
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

/**
 * Rewrite `file` with no descriptive metadata (location, camera, creation date) and no re-encoding. An MP4 or MOV comes out as MP4,
 * a WebM as WebM. Returns null when the file cannot be copied as it is. Tracks that are not video or audio (the data tracks an iPhone
 * adds) are left out, which is also where its location samples live.
 */
export async function copyWithoutTags(file: Blob, isWebm: boolean): Promise<Blob | null> {
  const mb = await loadMediabunny();
  const input = newInput(mb, file);
  try {
    const output = new mb.Output({ format: isWebm ? new mb.WebMOutputFormat() : new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    const conversion = await mb.Conversion.init({ input, output, tags: NO_TAGS, tracks: "primary", copy: { mode: "forced" }, showWarnings: false });
    const wanted = (await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()])).filter((t) => t !== null);
    if (!conversion.isValid || wanted.length === 0 || wanted.some((t) => !conversion.utilizedTracks.includes(t))) return null;
    await conversion.execute();
    const buffer = (output.target as InstanceType<Mediabunny["BufferTarget"]>).buffer;
    return buffer === null ? null : new Blob([buffer], { type: isWebm ? "video/webm" : MP4 });
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}

/**
 * An iPhone's HDR video (HLG or PQ, BT.2020) would be written as 8-bit H.264 still tagged HDR, and most players show that washed out
 * and grey. Drawing each frame on a 2D canvas makes the browser tone-map it to ordinary sRGB, which is what the encoder then sees.
 */
const flattener = () => {
  let canvas: OffscreenCanvas | null = null;
  return (sample: InstanceType<Mediabunny["VideoSample"]>): OffscreenCanvas => {
    if (canvas === null || canvas.width !== sample.displayWidth || canvas.height !== sample.displayHeight) canvas = new OffscreenCanvas(sample.displayWidth, sample.displayHeight);
    sample.draw(canvas.getContext("2d")!, 0, 0);
    return canvas;
  };
};

/** What the file is made of, read from its container. Null when there is no video track to read. */
async function describe(mb: Mediabunny, input: InstanceType<Mediabunny["Input"]>, bytes: number) {
  const video = await input.getPrimaryVideoTrack();
  if (video === null) return null;
  const audio = await input.getPrimaryAudioTrack();
  const stats = await video.computePacketStats(100).catch(() => null);
  const [width, height, rotation, videoCodec, audioCodec, canDecodeVideo, canDecodeAudio] = await Promise.all([
    video.getDisplayWidth(),
    video.getDisplayHeight(),
    video.getRotation(),
    video.getCodec(),
    audio?.getCodec() ?? null,
    video.canDecode(),
    audio?.canDecode() ?? true,
  ]);
  const source: SourceInfo = { videoCodec, audioCodec, width, height, rotation, fps: stats?.averagePacketRate ?? null, bytes };
  // Safari before 26 has no AudioDecoder. AAC sound can be cut without decoding it, a packet (about 0.02 s) at a time.
  const copyAudio = !canDecodeAudio && audioCodec === "aac";
  return { video, audio, source, copyAudio, decodable: canDecodeVideo && (canDecodeAudio || copyAudio) };
}

/**
 * Make the small MP4 for `cut` of `file`. Copies when the whole clip is already small and in the right codecs, and otherwise
 * decodes, cuts, shrinks and encodes H.264 at 2 Mbps with AAC stereo at 96 kbps. Never keeps the source's metadata. `signal` cancels it.
 */
export async function convertClip(file: File, duration: number, cut: Cut, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<ConvertResult> {
  const mb = await loadMediabunny();
  const input = newInput(mb, file);
  let conversion: Awaited<ReturnType<Mediabunny["Conversion"]["init"]>> | null = null;
  const stop = () => void conversion?.cancel();
  signal.addEventListener("abort", stop);
  try {
    const info = await describe(mb, input, file.size);
    if (info === null || !info.decodable) return { ok: false, reason: "unsupported" };
    if (signal.aborted) return { ok: false, reason: "canceled" };

    if (chooseRoute(info.source, duration, cut) === "copy") {
      const copied = await copyWithoutTags(file, false);
      if (copied !== null) {
        onProgress(1);
        return { ok: true, blob: copied, copied: true };
      }
    }

    const { width, height } = outputSize(info.source.width, info.source.height);
    if (!(await mb.canEncodeVideo("avc", { width, height, bitrate: OUTPUT.videoBitrate }))) return { ok: false, reason: "unsupported" };
    if (info.audio !== null && !info.copyAudio && !(await mb.canEncodeAudio("aac", { numberOfChannels: OUTPUT.audioChannels, bitrate: OUTPUT.audioBitrate }))) {
      // Firefox and desktop Linux have no AAC encoder: load the WASM one, and only now.
      (await import("@mediabunny/aac-encoder")).registerAacEncoder();
    }

    const hdr = await info.video.hasHighDynamicRange();
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    conversion = await mb.Conversion.init({
      input,
      output,
      // the whole clip is left uncut, so a clip of 3.47 s does not lose its last frames to the rounding of `usableSeconds`
      trim: isWholeClip(duration, cut) ? undefined : { start: cut.start, end: cut.start + cut.length },
      tags: NO_TAGS,
      tracks: "primary",
      video: {
        codec: "avc",
        width,
        height,
        fit: "fill",
        frameRate: outputFrameRate(info.source.fps),
        quality: new mb.Quality({ bitrate: OUTPUT.videoBitrate, bitrateMode: "variable" }),
        allowTransformationMetadata: false, // turn the picture upright in the pixels, not in a flag some players ignore
        forceTranscode: true,
        ...(hdr ? { process: flattener(), processedWidth: width, processedHeight: height } : {}),
      },
      audio: info.copyAudio ? {} : { codec: "aac", numberOfChannels: OUTPUT.audioChannels, quality: new mb.Quality({ bitrate: OUTPUT.audioBitrate }), forceTranscode: true },
      showWarnings: false,
    });
    const used = conversion.utilizedTracks;
    if (!conversion.isValid || !used.includes(info.video) || (info.audio !== null && !used.includes(info.audio))) return { ok: false, reason: "unsupported" };
    conversion.onProgress = onProgress;
    await conversion.execute();
    const buffer = (output.target as InstanceType<Mediabunny["BufferTarget"]>).buffer;
    return buffer === null ? { ok: false, reason: "failed" } : { ok: true, blob: new Blob([buffer], { type: MP4 }), copied: false };
  } catch (error) {
    return { ok: false, reason: signal.aborted || error instanceof mb.ConversionCanceledError ? "canceled" : "failed" };
  } finally {
    signal.removeEventListener("abort", stop);
    input.dispose();
  }
}

/**
 * About `count` frames spread over the video, as small JPEG data URLs, handed over one by one as they are decoded so the strip fills
 * from the left. A frame that cannot be read comes as null. Resolves when done, and stops early when `signal` aborts.
 */
export async function frameStrip(file: File, duration: number, count: number, frameWidth: number, onFrame: (index: number, url: string | null) => void, signal: AbortSignal): Promise<void> {
  const mb = await loadMediabunny();
  const input = newInput(mb, file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (track === null || !(await track.canDecode())) return;
    const sink = new mb.CanvasSink(track, { width: frameWidth, fit: "cover" });
    const usable = usableSeconds(duration);
    const times = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * usable);
    let index = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (signal.aborted) return;
      const canvas = wrapped?.canvas;
      onFrame(index++, canvas instanceof HTMLCanvasElement ? canvas.toDataURL("image/jpeg", 0.6) : null);
    }
  } catch {
    // the strip is a help for choosing: without frames the cut still works
  } finally {
    input.dispose();
  }
}
