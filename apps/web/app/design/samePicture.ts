// Whether two photos or clips look the same. The reward shows four at a time, on the page and in the saved video, and must never show one twice.
// It compares small copies and not the files, because the same photo saved again or sent through a chat app has other bytes.

const SIDE = 32;
/** Mean difference per value, 0 to 255. Copies of one photo, saved again as a small or poor JPEG, stay under 1. Different photos are over 40. */
const SAME = 2;
/** Seconds into a clip. Two clips are the same when all of these moments are, so a black first frame alone does not count. */
const MOMENTS = [0.1, 1, 2];

/** One small copy for a photo, one for each moment of a clip, and the hash of the file for a GIF, whose first picture says little about the rest. */
export type Look = readonly Uint8ClampedArray[];

export function looksSame(a: Look, b: Look): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  return a.every((small, n) => small.length === b[n]!.length && small.reduce((sum, v, i) => sum + Math.abs(v - b[n]![i]!), 0) / small.length < SAME);
}

function shrink(source: CanvasImageSource): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.fillStyle = "#fff"; // a see-through picture looks the same after it is saved as a JPEG
  context.fillRect(0, 0, SIDE, SIDE);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, SIDE, SIDE);
  return context.getImageData(0, 0, SIDE, SIDE).data;
}

async function lookOfClip(blob: Blob): Promise<Look> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(blob);
  const next = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("the clip gave no picture")), 5000);
      video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
    });
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const loaded = next("loadeddata");
    video.src = url;
    await loaded;
    const look: Uint8ClampedArray[] = [];
    for (const t of MOMENTS) {
      const there = next("seeked");
      video.currentTime = Number.isFinite(video.duration) ? Math.min(t, video.duration) : t;
      await there;
      look.push(shrink(video));
    }
    return look;
  } finally {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

/** Empty when the browser cannot show the file. Then nothing is refused. */
export async function lookOf(blob: Blob, kind: "image" | "video"): Promise<Look> {
  try {
    if (kind === "video") return await lookOfClip(blob);
    if (blob.type === "image/gif") return [new Uint8ClampedArray(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))];
    const bitmap = await createImageBitmap(blob);
    try {
      return [shrink(bitmap)];
    } finally {
      bitmap.close();
    }
  } catch {
    return [];
  }
}
