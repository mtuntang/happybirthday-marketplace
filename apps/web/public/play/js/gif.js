/* ==========================================================================
   GIF: writes the moving print (print.js, `moving`), in the browser.
   An ES module, loaded only when someone saves one. A GIF frame holds 256
   colours, so each shot (one set of photos) gets its own: the pixel art's
   colours exactly as they are, and the rest shared out to the photos, which
   are dithered. A pixel that did not change since the last frame is written
   as "transparent", which is what keeps the file small.
   ========================================================================== */
import { GIFEncoder, quantize } from "./vendor/gifenc.js";

const ART_MAX = 112;    // palette entries the pixel art may take
const CLEAR = 255;      // the "same as before" index
const SAME = 20;        // a change this small in r + g + b is video noise, not motion
const SPREAD = 22;      // dither strength
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => ((v + 0.5) / 16 - 0.5) * SPREAD);
const rgb = (d, i) => (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];

export function createGif(width, height, delay) {
  const encoder = GIFEncoder();
  const shown = new Uint8ClampedArray(width * height * 4); // what the viewer sees now, before dithering
  let started = false, opening = null; // `opening`: the first shot's colours

  /** Colours for a shot, from a few of its frames. `photo[p]` is 1 where pixel p belongs to a photo. `counts` already holds the party's. */
  function colours(samples, photo, counts) {
    const bits = [];
    for (const d of samples)
      for (let p = 0; p < photo.length; p++) {
        if (photo[p]) { if (p % 5 === 0) bits.push(d[p * 4], d[p * 4 + 1], d[p * 4 + 2], 255); }
        else { const c = rgb(d, p * 4); counts.set(c, (counts.get(c) || 0) + 1); }
      }
    const art = [...counts].sort((a, b) => b[1] - a[1]).slice(0, ART_MAX).map(([c]) => c);
    const palette = art.map((c) => [c >> 16, (c >> 8) & 255, c & 255]);
    if (bits.length) palette.push(...quantize(new Uint8ClampedArray(bits), CLEAR - palette.length).map((c) => c.slice(0, 3)));
    return { palette, exact: new Map(art.map((c, i) => [c, i])), near: new Int16Array(65536).fill(-1) };
  }

  return {
    /**
     * One shot of `count` frames. `frame(i)` resolves to the RGBA of its i-th frame. `scenes` are the RGBA of every party
     * behind it, unscaled: a wave or a balloon that three samples miss must still find its own colour.
     * `closing` is for the frames that lead back into the first shot: they use its colours, and the last one is drawn exactly,
     * so the picture does not change shade when the file starts again. The first shot's `scenes` must hold theirs too.
     */
    async shot(count, frame, photo, scenes, closing = false) {
      const counts = new Map();
      for (const d of scenes) for (let o = 0; o < d.length; o += 4) { const c = rgb(d, o); counts.set(c, (counts.get(c) || 0) + 1); }
      const samples = [], first = !started, shared = first || closing; // the first shot's colours are the file's own; every later frame carries its shot's
      if (!closing) for (const i of new Set([0, count >> 1, count - 1])) samples.push(new Uint8ClampedArray(await frame(i)));
      const own = closing ? opening : colours(samples, photo, counts), { palette, exact, near } = own;
      if (first) opening = own;
      const nearest = (r, g, b) => {
        const key = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
        if (near[key] >= 0) return near[key];
        let best = 0, least = Infinity;
        for (let i = 0; i < palette.length; i++) {
          const c = palette[i], dr = c[0] - r, dg = c[1] - g, db = c[2] - b, far = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (far < least) { least = far; best = i; }
        }
        return (near[key] = best);
      };
      const table = [...palette];
      while (table.length < 256) table.push([0, 0, 0]);
      const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
      for (let i = 0; i < count; i++) {
        const d = await frame(i), index = new Uint8Array(width * height), same = closing && i === count - 1 ? 0 : SAME;
        for (let p = 0, o = 0; p < index.length; p++, o += 4) {
          const moved = Math.abs(d[o] - shown[o]) + Math.abs(d[o + 1] - shown[o + 1]) + Math.abs(d[o + 2] - shown[o + 2]);
          if (started && moved <= (photo[p] ? same : 0)) { index[p] = CLEAR; continue; }
          shown[o] = d[o]; shown[o + 1] = d[o + 1]; shown[o + 2] = d[o + 2];
          const art = photo[p] ? undefined : exact.get(rgb(d, o));
          if (art !== undefined) { index[p] = art; continue; }
          const t = photo[p] ? BAYER[((((p / width) | 0) & 3) << 2) | (p % width & 3)] : 0;
          index[p] = nearest(clamp(d[o] + t) | 0, clamp(d[o + 1] + t) | 0, clamp(d[o + 2] + t) | 0);
        }
        // dispose 1: leave the picture up, so the next frame only draws what changed. repeat 0: forever
        encoder.writeFrame(index, width, height, { palette: shared && started ? null : table, delay, repeat: 0, transparent: started, transparentIndex: CLEAR, dispose: 1 });
        started = true;
      }
    },
    finish() {
      encoder.finish();
      return new Blob([encoder.bytes()], { type: "image/gif" });
    },
  };
}
