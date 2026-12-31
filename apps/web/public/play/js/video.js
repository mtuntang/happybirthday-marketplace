/* ==========================================================================
   VIDEO: writes the moving print (print.js, `video`) as an MP4, in the browser.
   An ES module, loaded only when someone saves. It uses the browser's own H.264 encoder through Mediabunny
   (js/vendor/mediabunny.js, MPL-2.0), so there is no encoder of ours in it.
   The caller draws ONE round of the loop on `canvas` and calls `frame()` after each picture. `finish(rounds)` writes
   the round again and again without drawing it again: the packets of the first round are written with new times.
   The first `warm` frames are the end of the round, drawn first and thrown away: an encoder that has just started gives its first
   second a poor picture (a photo is soft until it has caught up), and that second would open the file and every round.
   Every round opens on a key frame, and the encoder keeps no frame back to reorder (no B-frames), so a round
   never looks at a picture of the round before it. The file has its index at the front, one video track, no sound and no tags.
   ========================================================================== */
import { BufferTarget, CanvasSource, EncodedVideoPacketSource, Mp4OutputFormat, NullTarget, Output } from "./vendor/mediabunny.js";

/** `size` is [width, height]; `config` is `{ codec, bitrate, fps }` (print.js, VIDEO). */
export function createVideo(size, config) {
  const [width, height] = size, { codec, bitrate, fps, warm } = config;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const packets = [];
  let meta = null, count = 0;
  const source = new CanvasSource(canvas, {
    codec: "avc", bitrate, fullCodecString: codec, latencyMode: "quality", keyFrameInterval: 2,
    onEncodedPacket: (packet, info) => { packets.push(packet); if (!meta && info && info.decoderConfig) meta = info; },
  });
  const scratch = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new NullTarget() });
  scratch.addVideoTrack(source, { frameRate: fps });
  const started = scratch.start();

  return {
    canvas,
    /** Encode what is on the canvas as the next frame: the `warm` frames before the round first, then the round. Waits when the encoder is behind. */
    async frame() {
      await started;
      await source.add(count / fps, 1 / fps, count === warm ? { keyFrame: true } : undefined); // the round opens on a key frame
      count++;
    },
    /** The file: the round written `rounds` times. */
    async finish(rounds) {
      await started;
      await scratch.finalize();
      if (count <= warm || !meta || packets.length !== count) throw new Error("the video has no frames");
      const round = (count - warm) / fps, kept = packets.slice(warm);
      const target = new BufferTarget();
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
      output.setMetadataTags({ creationTime: null });
      const track = new EncodedVideoPacketSource("avc");
      output.addVideoTrack(track, { frameRate: fps });
      await output.start();
      for (let r = 0; r < rounds; r++)
        for (const [i, packet] of kept.entries())
          await track.add(packet.clone({ timestamp: packet.timestamp - warm / fps + r * round }), r || i ? undefined : meta);
      await output.finalize();
      const file = new Uint8Array(target.buffer);
      // Two places name the program that wrote the file ("Mediabunny"): tags by another name, so they go. First the picture entry's compressor
      // name, 32 bytes after the entry's type (4) and 42 bytes of fixed fields. An empty name is just zeros.
      const find = (word, from) => { for (let i = from; i + 4 <= file.length; i++) if (file[i] === word.charCodeAt(0) && file[i + 1] === word.charCodeAt(1) && file[i + 2] === word.charCodeAt(2) && file[i + 3] === word.charCodeAt(3)) return i; return -1; };
      const entry = find("stsd", 0) + 16; // type, version and flags, the number of entries, then the first entry's size and type
      if (entry > 16 && String.fromCharCode(...file.subarray(entry, entry + 4)) === "avc1") file.fill(0, entry + 4 + 42, entry + 4 + 42 + 32);
      // and the track's handler name ("MediabunnyVideoHandler"): 24 bytes into the box, to its end
      const hdlr = find("hdlr", 0) - 4;
      if (hdlr >= 0) file.fill(0, hdlr + 8 + 24, hdlr + new DataView(file.buffer).getUint32(hdlr));
      return new Blob([file], { type: "video/mp4" });
    },
  };
}
