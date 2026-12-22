// Getting a picked file ready to upload. `planImage` and `fitWithin` are pure and run under `bun test`.
// `prepareImage` is the browser half: it decodes, shrinks and re-encodes through a canvas.
import { assetPolicy, type AssetContentType } from "@hbm/spec";

export const MAX_LONG_SIDE = 1600;
export const JPEG_QUALITY = 0.85;

const MB = 1024 * 1024;
export const MAX_MB = assetPolicy.limits.image.maxBytes / MB;

export type ImagePlan =
  /** A GIF keeps its bytes: any re-encode through a canvas would flatten it to one frame. */
  | { kind: "keep"; contentType: "image/gif" }
  /** A photo is redrawn at most `MAX_LONG_SIDE` wide, which also drops its EXIF (camera, GPS) with it. */
  | { kind: "redraw"; contentType: "image/jpeg" | "image/png" | "image/webp" }
  | { kind: "refuse"; message: string };

const isHeic = (f: { type: string; name: string }) => /^image\/hei[cf]$/.test(f.type) || (f.type === "" && /\.hei[cf]$/i.test(f.name));

/** What to do with a picked file, from its type and size alone. */
export function planImage(file: { type: string; name: string; size: number }): ImagePlan {
  if (isHeic(file)) return { kind: "refuse", message: "This is a HEIC photo, which browsers cannot open here. Convert it to JPEG first, or add it from an iPhone or iPad, which converts it for you." };
  if (file.type === "image/gif") {
    return file.size <= assetPolicy.limits.image.maxBytes ? { kind: "keep", contentType: "image/gif" } : { kind: "refuse", message: `This GIF is over ${MAX_MB} MB. A GIF cannot be shrunk without losing its animation, so pick a shorter one.` };
  }
  if (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp") return { kind: "redraw", contentType: file.type };
  return { kind: "refuse", message: "Only JPEG, PNG, GIF and WebP photos, and MP4, WebM and MOV clips, can be added." };
}

/** `width` x `height` scaled down, never up, so the longer side is at most `max`. */
export function fitWithin(width: number, height: number, max = MAX_LONG_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** A file ready to upload, or the reason it is not. `notice` is something the buyer should know about a file that went through. */
export type Prepared = { ok: true; blob: Blob; contentType: AssetContentType; notice?: string } | { ok: false; message: string };

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Decode `file`, shrink it to fit, and encode it again. A GIF passes through as it is. */
export async function prepareImage(file: File): Promise<Prepared> {
  const plan = planImage(file);
  if (plan.kind === "refuse") return { ok: false, message: plan.message };
  if (plan.kind === "keep") return { ok: true, blob: file, contentType: plan.contentType };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file); // applies the photo's EXIF rotation
  } catch {
    return { ok: false, message: `${file.name} could not be read as an image.` };
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return { ok: false, message: "This browser cannot resize photos." };

    const draw = (flatten: boolean) => {
      context.clearRect(0, 0, width, height);
      if (flatten) {
        context.fillStyle = "#fff"; // JPEG has no transparency, and a transparent pixel would turn black
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(bitmap, 0, 0, width, height);
    };

    // A JPEG stays a JPEG. A PNG or WebP keeps its transparency unless it is too big, and then it becomes a JPEG.
    const attempts: [type: string, quality: number | undefined, flatten: boolean][] =
      plan.contentType === "image/jpeg"
        ? [["image/jpeg", JPEG_QUALITY, true], ["image/jpeg", 0.7, true]]
        : [[plan.contentType, JPEG_QUALITY, false], ["image/jpeg", JPEG_QUALITY, true], ["image/jpeg", 0.7, true]];
    for (const [type, quality, flatten] of attempts) {
      draw(flatten);
      const blob = await encode(canvas, type, quality);
      // A browser that cannot write `type` hands back a PNG. Trust what it wrote, not what was asked.
      if (blob && blob.size <= assetPolicy.limits.image.maxBytes && (assetPolicy.contentTypes as readonly string[]).includes(blob.type)) {
        return { ok: true, blob, contentType: blob.type as AssetContentType };
      }
    }
    return { ok: false, message: `${file.name} is still over ${MAX_MB} MB after shrinking it.` };
  } finally {
    bitmap.close();
  }
}
