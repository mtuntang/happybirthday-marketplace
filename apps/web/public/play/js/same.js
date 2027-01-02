/* ==========================================================================
   SAME: which photos and clips of a reward are the same picture.
   A buyer can add one photo twice, and each upload has an address of its own,
   so only the pictures can tell. They are compared as small copies, because the
   same photo saved again or sent through a chat app has other bytes.
   Used by ui.js, which leaves the second one out.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const SIDE = 32;
  const SAME = 2;              // mean difference per value, 0 to 255: copies of one photo stay under 1, different photos are over 40
  const MOMENTS = [0.1, 1, 2]; // seconds into a clip: all must match, so a black first frame alone does not count
  const WAIT_MS = 8000;        // a photo or clip that has not loaded by then is shown unchecked

  function small(source) {
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    c.width = c.height = SIDE;
    x.fillStyle = "#fff"; x.fillRect(0, 0, SIDE, SIDE); // a see-through picture looks the same after it is saved as a JPEG
    x.imageSmoothingQuality = "high";
    x.drawImage(source, 0, 0, SIDE, SIDE);
    return x.getImageData(0, 0, SIDE, SIDE).data;
  }
  const alike = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length < SAME;
  const event = (el, name) => new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error("late")), WAIT_MS);
    el.addEventListener(name, () => { clearTimeout(late); resolve(); }, { once: true });
    el.addEventListener("error", () => { clearTimeout(late); reject(new Error("media")); }, { once: true });
  });
  const bytes = async (src) => new Uint8Array(await (await fetch(src)).arrayBuffer());
  async function moments(src) {
    const v = document.createElement("video");
    Object.assign(v, { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" });
    const loaded = event(v, "loadeddata");
    v.src = src;
    await loaded;
    const seen = [];
    for (const t of MOMENTS) {
      const there = event(v, "seeked");
      v.currentTime = Math.min(t, v.duration);
      await there;
      seen.push(small(v));
    }
    v.removeAttribute("src"); v.load();
    return seen;
  }

  /** What is known of an item once it has loaded, or null. `el` is its `<img>` or `<video>` on the page. */
  async function look(el) {
    try {
      if (el instanceof HTMLVideoElement) {
        if (el.readyState < 1) await event(el, "loadedmetadata");
        return { kind: "clip", src: el.src, seconds: el.duration };
      }
      if (!el.complete) await event(el, "load");
      return { kind: /\.gif$/.test(el.src) ? "gif" : "photo", src: el.src, small: small(el) };
    } catch { return null; }
  }
  async function same(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    try {
      if (a.kind === "clip") {
        if (Math.abs(a.seconds - b.seconds) > 0.1) return false;
        const [x, y] = await Promise.all([a, b].map((c) => (c.moments ??= moments(c.src))));
        return x.every((m, i) => alike(m, y[i]));
      }
      if (!alike(a.small, b.small)) return false;
      if (a.kind === "photo") return true;
      const [x, y] = await Promise.all([a, b].map((g) => (g.bytes ??= bytes(g.src)))); // two GIFs can open on one picture and go on differently
      return x.length === y.length && x.every((v, i) => v === y[i]);
    } catch { return false; }
  }

  /**
   * Go through `els` in their order. `shown(el)` is called for a picture that is not there yet, `copy(el)` for one that is.
   * Resolves when every one has had its call.
   */
  HB.findCopies = async function (els, shown, copy) {
    const looks = els.map(look);
    const before = { img: [], video: [] };
    await Promise.all(["img", "video"].map(async (tag) => {
      for (const [i, el] of els.entries()) {
        if (el.localName !== tag) continue;
        const mine = await looks[i];
        const found = (await Promise.all(before[tag].map((other) => same(mine, other)))).some(Boolean);
        if (found) copy(el);
        else { before[tag].push(mine); shown(el); }
      }
    }));
  };
})(window.HB);
