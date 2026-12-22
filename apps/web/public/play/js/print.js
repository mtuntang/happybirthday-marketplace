/* ==========================================================================
   PRINT: the reward as a photobooth print
   The backdrop is this card's own party: the live stage is copied along the
   bottom of the print, and its sky carries on up behind the photos. So every
   mix of packs prints differently, with no art of its own here. On top go the
   title in the pixel font, the photos (or the letter) the page lays out, and
   the packs' stickers on their corners (`print.stickers` of the occasion and
   the scenery: [{ sprite, swaps? }]).
   Everything is measured in WORLD pixels, the stage's own unit, so the saved
   picture is the same drawing at a larger scale.
   Loaded after party's helpers (sprites, font) and used by ui.js.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const TOP_ROWS = 10;       // the stage's top rows hold the goal counter, so the copy starts below them
  const MARGIN = 10, GAP = 5, HEAD_PAD = 9;
  const FOOT = 64;           // rows of the party left clear under the photos: the tallest centerpiece, candles lit, is 61
  const MIN_CELL = 40;       // below this a face is too small to enjoy: the print scrolls instead
  const PAPER = 3;           // the white edge of the print (.print in style.css draws it on the page)
  const SAVE_WIDTH = 2048;   // px, about 300 dpi on a 7 inch print
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  const colour = (c) => HB.PALETTE[c] || c;
  const today = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

  /**
   * root: the element that is the print. It holds `canvas.print-back`, the title, the photos or letter (`.print-item`s)
   * and `canvas.print-front`. `title` is the full line, `lines` its short form for a narrow print, `name` may be null.
   */
  HB.createPrint = function ({ root, stage, title, lines, name, from }) {
    const back = root.querySelector(".print-back"), front = root.querySelector(".print-front");
    const items = () => [...root.querySelectorAll(".print-item")].filter((el) => !el.hidden && !el.hasAttribute("data-away")); // away: waiting its turn in a frame
    const stickers = [HB.pack.occasion, HB.pack.scenery].map((p) => (p.print && p.print.stickers) || []);
    const sky = HB.pack.scenery.lockColors.slice(0, 3).map(colour);
    const font = HB.font;
    const love = from && font.supports(from) ? `LOVE, ${from}` : "";
    let w = 0, h = 0, k = 1, dpr = 1, timer = 0;

    /* ---- title: one line when it fits at double size, else the occasion's words with the name under them ---- */
    function titleRows() {
      const fits = (s, scale) => font.measure(s, scale) <= w - 16;
      if (fits(title, 2)) return [{ text: title, scale: 2 }];
      const words = lines.join(" ");
      const rows = (fits(words, 2) ? [words] : lines).map((text) => ({ text, scale: 2 }));
      if (name) rows.push({ text: `${name} ♥`, scale: fits(`${name} ♥`, 2) ? 2 : 1 });
      return rows;
    }
    const headHeight = () => HEAD_PAD + titleRows().reduce((sum, r) => sum + 5 * r.scale + 5, 0) + 3;

    /* ---- size: a whole number of screen px per world px, as wide as the stage's own world ---- */
    function layout() {
      const room = root.parentElement.clientWidth;
      if (!room) return;
      dpr = Math.max(1, window.devicePixelRatio || 1);
      w = stage.width;
      k = Math.max(1, Math.floor((Math.min(room, 800) * dpr) / w));
      const px = k / dpr;
      const n = items().reduce((sum, el) => sum + (el.classList.contains("wide") ? 2 : 1), 0);
      const cols = w < 200 ? Math.min(n, 2) : n === 5 || n === 6 ? 3 : Math.min(n, 4);
      // As wide as the row allows, but no taller than the screen has room for, so the title, the photos and the party show at once.
      const dialog = root.closest("dialog"), rows = Math.ceil(n / cols);
      const free = (window.innerHeight * 0.96 - (dialog.offsetHeight - root.parentElement.offsetHeight)) / px - 8 - headHeight() - FOOT - GAP * (rows - 1);
      const tall = Math.floor((free / rows - 4) * 0.75) + 4;
      const cell = Math.max(MIN_CELL, Math.min(w < 200 ? 90 : 62, Math.floor((w - MARGIN * 2 - GAP * (cols - 1)) / cols), tall));
      const set = (key, v) => root.style.setProperty(key, `${v * px}px`);
      set("--px", 1);
      set("--print-w", w);
      set("--head", headHeight());
      set("--foot", FOOT);
      set("--gap", GAP);
      set("--row", cols * cell + (cols - 1) * GAP + 1);
      set("--cell", cell);
      set("--photo-h", Math.round(((cell - 4) * 4) / 3));
      h = Math.round(root.offsetHeight / px);
      for (const c of [back, front]) { c.width = w * k; c.height = h * k; }
      paintBack(back.getContext("2d"), k);
      paintFront(front.getContext("2d"), k);
    }
    /** Where the page put an item, in world px. */
    function boxOf(el) {
      const a = root.getBoundingClientRect(), b = el.getBoundingClientRect(), s = w / a.width;
      return { x: (b.left - a.left) * s, y: (b.top - a.top) * s, w: b.width * s, h: b.height * s };
    }

    /* ---- the backdrop ---- */
    const sceneTop = () => h - (stage.height - TOP_ROWS);
    function paintSky(x) {
      // the sky colours above the copy: the stage starts in its first band, so only that one shows unless the print is very tall
      const top = Math.max(0, sceneTop());
      x.fillStyle = sky[0];
      x.fillRect(0, 0, w, top + 1);
      for (let i = 0; i < (w * top) / 260; i++) { // a few still specks, so a tall sky is not a flat slab
        const sx = (i * 73 + 17) % w, sy = (i * 41 + 7) % Math.max(1, top - 2);
        x.fillStyle = i % 4 ? "rgba(255,249,235,.4)" : "rgba(255,249,235,.85)";
        x.fillRect(sx, sy, 1, 1);
      }
    }
    function paintScene(x) {
      const first = Math.max(TOP_ROWS, stage.height - h), rows = stage.height - first;
      x.drawImage(stage, 0, first, w, rows, 0, h - rows, w, rows);
      const both = `${love}  ${today()}`, stamp = love && font.measure(both) <= w - 12 ? both : today();
      font.text(x, stamp, 6, h - 10, { color: "W", outline: "K" });
    }
    function paintTitle(x) {
      let y = HEAD_PAD;
      for (const r of titleRows()) {
        font.text(x, r.text, w / 2 + r.scale, y + r.scale, { color: "m", outline: "K", scale: r.scale, align: "center" });
        font.text(x, r.text, w / 2, y, { color: "Y", outline: "K", scale: r.scale, align: "center" });
        y += 5 * r.scale + 5;
      }
    }
    const scaled = (x, s, fn) => { x.setTransform(s, 0, 0, s, 0, 0); x.imageSmoothingEnabled = false; fn(x); x.setTransform(1, 0, 0, 1, 0, 0); };
    const paintBack = (x, s) => scaled(x, s, () => { paintSky(x); paintScene(x); paintTitle(x); });

    /* ---- stickers: the occasion's and the scenery's take turns on the corners ---- */
    function paintFront(x, s) {
      scaled(x, s, () => {
        x.clearRect(0, 0, w, h);
        const all = items(), one = all.length === 1;
        all.forEach((el, i) => {
          const b = boxOf(el);
          // one sticker a photo, on alternating corners, so two never meet in the gap between photos
          const corners = one ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [i % 2 ? [1, 1] : [0, 0]];
          corners.forEach(([cx, cy], j) => {
            const turn = i + j, set = stickers[turn % 2].length ? stickers[turn % 2] : stickers[(turn + 1) % 2];
            if (!set.length) return;
            const { sprite, swaps } = set[(turn >> 1) % set.length];
            const sw = sprite[0].length, sh = sprite.length;
            const sx = Math.min(Math.max(b.x + cx * b.w - sw / 2 + (cx ? -1 : 1), 1), w - sw - 1);
            HB.draw(x, sprite, sx, b.y + cy * b.h - sh / 2 + (cy ? -2 : 1), { swaps });
          });
        });
      });
    }

    /* ---- the party goes on under the photos while the print is open ---- */
    function start() {
      stop();
      layout();
      let last = 0;
      const tick = (now) => {
        timer = requestAnimationFrame(tick);
        if (now - last < 33) return;
        last = now;
        if (back.width !== stage.width * k) layout(); // the stage was resized
        scaled(back.getContext("2d"), k, (x) => { paintScene(x); paintTitle(x); }); // a tall stage reaches up behind the title
      };
      timer = requestAnimationFrame(tick);
    }
    function stop() { cancelAnimationFrame(timer); }

    /* ---- saving: the same drawing, larger, with the photos in it ---- */
    const once = (el, ok) => new Promise((resolve, reject) => { el.addEventListener(ok, resolve, { once: true }); el.addEventListener("error", () => reject(new Error("media")), { once: true }); });
    /** A copy of the photo that a canvas may read back. A stored one is behind a redirect to the bucket, so it is fetched. */
    async function readable(el) {
      const res = await fetch(el.currentSrc || el.src);
      if (!res.ok) throw new Error(`photo ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const clip = el instanceof HTMLVideoElement;
      const copy = document.createElement(clip ? "video" : "img");
      const done = () => URL.revokeObjectURL(url);
      if (clip) {
        copy.muted = true; copy.playsInline = true; copy.preload = "auto";
        const loaded = once(copy, "loadeddata");
        copy.src = url;
        await loaded;
        const at = Math.min(el.currentTime || 0, Math.max(0, copy.duration - 0.1)); // the frame on screen now
        if (at > 0.05) { const seeked = once(copy, "seeked"); copy.currentTime = at; await seeked; }
        return { el: copy, w: copy.videoWidth, h: copy.videoHeight, done };
      }
      const loaded = once(copy, "load");
      copy.src = url;
      await loaded;
      return { el: copy, w: copy.naturalWidth, h: copy.naturalHeight, done };
    }
    function paintLetter(x, el, s) {
      const b = boxOf(el), css = root.getBoundingClientRect().width / w; // css px per world px
      x.fillStyle = colour("K"); x.fillRect((b.x - 1) * s, (b.y - 1) * s, (b.w + 2) * s, (b.h + 2) * s);
      x.fillStyle = colour("W"); x.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
      for (const p of el.querySelectorAll("p")) {
        const st = getComputedStyle(p), pb = boxOf(p), line = parseFloat(st.lineHeight) / css;
        x.font = `${(parseFloat(st.fontSize) / css) * s}px ${st.fontFamily}`;
        x.fillStyle = st.color; x.textBaseline = "middle"; x.textAlign = st.textAlign === "right" ? "right" : "left";
        const left = (st.textAlign === "right" ? pb.x + pb.w : pb.x) * s;
        let row = "", y = pb.y + line / 2;
        const flush = () => { x.fillText(row, left, y * s); y += line; };
        for (const word of p.textContent.split(/\s+/)) {
          const next = row ? `${row} ${word}` : word;
          if (row && x.measureText(next).width > pb.w * s + 1) { flush(); row = word; } else row = next;
        }
        flush();
      }
    }
    /** The print as a PNG blob. Rejects when a photo cannot be read. */
    async function picture() {
      const s = Math.max(1, Math.round(SAVE_WIDTH / w));
      const media = await Promise.all(items().map(async (el) => { const m = el.querySelector("img, video"); return { el, m: m && (await readable(m)), box: m && boxOf(m) }; }));
      const c = document.createElement("canvas");
      c.width = w * s; c.height = h * s;
      const x = c.getContext("2d");
      paintBack(x, s);
      for (const { el, m, box } of media) {
        if (!m) { paintLetter(x, el, s); continue; }
        const b = boxOf(el);
        x.fillStyle = colour("K"); x.fillRect((b.x - 1) * s, (b.y - 1) * s, (b.w + 2) * s, (b.h + 2) * s);
        x.fillStyle = colour("W"); x.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
        const cover = Math.max(box.w / m.w, box.h / m.h), sw = box.w / cover, sh = box.h / cover;
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
        x.drawImage(m.el, (m.w - sw) / 2, (m.h - sh) / 2, sw, sh, box.x * s, box.y * s, box.w * s, box.h * s);
        m.done();
      }
      const f = document.createElement("canvas");
      f.width = c.width; f.height = c.height;
      paintFront(f.getContext("2d"), s);
      x.drawImage(f, 0, 0);
      const sheet = document.createElement("canvas"), edge = PAPER * s;
      sheet.width = c.width + edge * 2; sheet.height = c.height + edge * 2;
      const y = sheet.getContext("2d");
      y.fillStyle = colour("W"); y.fillRect(0, 0, sheet.width, sheet.height);
      y.drawImage(c, edge, edge);
      return new Promise((resolve, reject) => sheet.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("picture"))), "image/png"));
    }

    return { start, stop, layout, picture };
  };
})(window.HB);
