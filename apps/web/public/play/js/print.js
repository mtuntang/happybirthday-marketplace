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
  const MIN_CELL = { tall: 60, wide: 40 }; // below this a face is too small for the print: the whole print gets smaller instead
  const SIDE = 270;          // css px for the buttons beside a tall print
  const PAPER = 3;           // the white edge of the print (.print in style.css draws it on the page)
  const GIF_SCALE = 3;       // px per world px in the moving print
  const FRAME_MS = 100;
  const LEAD = 12;           // frames a change of photos takes: four frames, one after another
  const FADE = 5;            // frames in which one photo turns into the next, and a clip's end into its start
  const BLEND = 10;          // frames in which the end of the party turns into its start
  const REEL = 150 + BLEND;  // frames of the party kept for a moving print: its longest is 15 s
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
    let reel = [], reelAt = 0; // the party's last seconds, a small copy every FRAME_MS

    /* ---- title: one line when it fits at double size, else the occasion's words with the name under them ---- */
    function titleRows() {
      const fits = (s, scale) => font.measure(s, scale) <= w - 16;
      if (fits(title, 2)) return [{ text: title, scale: 2 }];
      const words = lines.join(" ");
      const rows = (fits(words, 2) ? [words] : lines).map((text) => ({ text, scale: 2 }));
      if (name) rows.push({ text: `${name} ♥`, scale: fits(`${name} ♥`, 2) ? 2 : 1 });
      return rows;
    }
    // a row with an accent over its letters (or a hook under them) is taller by those rows; one without is unchanged
    const rowHeight = (r) => { const e = font.extent(r.text, r.scale); return e.up + 5 * r.scale + e.down + 5; };
    const headHeight = () => HEAD_PAD + titleRows().reduce((sum, r) => sum + rowHeight(r), 0) + 3;

    /* ---- size: the largest at which the whole print is on the screen, in whole screen px per world px when that costs little ---- */
    function layout() {
      const tray = root.parentElement, dialog = root.closest("dialog");
      if (!tray.clientWidth) return;
      dpr = Math.max(1, window.devicePixelRatio || 1);
      if (w !== stage.width || (reel.length && reel[0].height !== stage.height - TOP_ROWS)) reel = [];
      w = stage.width;
      const side = w < 200 && window.innerWidth > window.innerHeight; // a tall print on a wide screen: the buttons go beside it (style.css)
      dialog.classList.toggle("is-side", side);
      const room = side ? window.innerWidth * 0.94 - SIDE : tray.clientWidth;
      const free = window.innerHeight * 0.96 - (side ? tray.offsetTop : dialog.offsetHeight - tray.offsetHeight);
      const widest = Math.min(room, 800) / (w + PAPER * 2 + 2), letter = !root.querySelector(".polaroid");
      let px = widest;
      while (px > (letter ? 1.4 : 0.6) && !fit(px, free)) px -= 0.05;
      if (!fit(px, free)) px = Math.min(widest, 480 / w); // only a long letter: it scrolls
      const whole = Math.floor(px * dpr + 0.01) / dpr;
      if (whole >= px * 0.85) px = whole;
      fit(px, free);
      k = Math.max(1, Math.ceil(px * dpr - 0.01));
      root.classList.toggle("is-soft", Math.abs(px * dpr - k) > 0.01); // between two whole sizes: smooth it, or some pixels come out wider
      h = Math.round(root.offsetHeight / px);
      for (const c of [back, front]) { c.width = w * k; c.height = h * k; }
      paintBack(back.getContext("2d"), k);
      paintFront(front.getContext("2d"), k);
    }
    /** Lay the page out at `px` css px per world px. True when all of it fits in `free` css px. */
    function fit(px, free) {
      const narrow = w < 200;
      const n = items().reduce((sum, el) => sum + (el.classList.contains("wide") ? 2 : 1), 0);
      const cols = narrow ? Math.min(n, 2) : n === 5 || n === 6 ? 3 : Math.min(n, 4), rows = Math.ceil(n / cols);
      // As wide as the row allows, but no taller than there is room for, so the title, the photos and the party show at once.
      const tall = Math.floor(((free / px - 8 - headHeight() - FOOT - GAP * (rows - 1)) / rows - 4) * 0.75) + 4;
      const cell = Math.max(narrow ? MIN_CELL.tall : MIN_CELL.wide, Math.min(narrow ? 90 : 62, Math.floor((w - MARGIN * 2 - GAP * (cols - 1)) / cols), tall));
      const set = (key, v) => root.style.setProperty(key, `${v * px}px`);
      set("--px", 1);
      set("--print-w", w);
      set("--head", headHeight());
      set("--foot", FOOT);
      set("--gap", GAP);
      set("--row", cols * cell + (cols - 1) * GAP + 1);
      set("--cell", cell);
      set("--photo-h", Math.round(((cell - 4) * 4) / 3));
      return root.offsetHeight + 7 * px <= free;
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
      paintParty(x, stage, TOP_ROWS);
      paintStamp(x);
    }
    /** `party` is the stage, or a copy of it that starts `skip` rows further down. */
    function paintParty(x, party, skip) {
      const first = Math.max(skip, party.height - h), rows = party.height - first;
      x.drawImage(party, 0, first, w, rows, 0, h - rows, w, rows);
    }
    function paintStamp(x) {
      const both = `${love}  ${today()}`, stamp = love && font.measure(both) <= w - 12 ? both : today();
      font.text(x, stamp, 6, h - 10, { color: "W", outline: "K" });
    }
    function paintTitle(x) {
      let y = HEAD_PAD;
      for (const r of titleRows()) {
        const lift = font.extent(r.text, r.scale).up;
        font.text(x, r.text, w / 2 + r.scale, y + lift + r.scale, { color: "m", outline: "K", scale: r.scale, align: "center" });
        font.text(x, r.text, w / 2, y + lift, { color: "Y", outline: "K", scale: r.scale, align: "center" });
        y += rowHeight(r);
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
        film(now);
        scaled(back.getContext("2d"), k, (x) => { paintScene(x); paintTitle(x); }); // a tall stage reaches up behind the title
      };
      timer = requestAnimationFrame(tick);
    }
    function stop() { cancelAnimationFrame(timer); reel = []; }
    /* A moving print needs seconds of party. Filming while the print is open means most of them are there when it is asked for. */
    function film(now) {
      if (now < reelAt) return;
      reelAt = now - reelAt > FRAME_MS ? now + FRAME_MS : reelAt + FRAME_MS;
      const copy = reel.length >= REEL ? reel.shift() : document.createElement("canvas");
      copy.width = w; copy.height = stage.height - TOP_ROWS;
      copy.getContext("2d").drawImage(stage, 0, -TOP_ROWS);
      reel.push(copy);
    }

    /* ---- saving: the same drawing, larger, with the photos in it ---- */
    const MEDIA_MS = 15000; // the longest wait for a photo or a clip before saving gives up
    /** The next `ok` event. A device that has too many videos open can leave one waiting for ever, with no error, so there is a limit. */
    const once = (el, ok) => new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(new Error("media timeout")), MEDIA_MS);
      el.addEventListener(ok, () => { clearTimeout(late); resolve(); }, { once: true });
      el.addEventListener("error", () => { clearTimeout(late); reject(new Error("media")); }, { once: true });
    });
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
      const css = root.getBoundingClientRect().width / w; // css px per world px
      paintPaper(x, boxOf(el), s);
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
    /** Paper with its ink edge, for the item in `box` (world px). */
    function paintPaper(x, b, s) {
      x.fillStyle = colour("K"); x.fillRect((b.x - 1) * s, (b.y - 1) * s, (b.w + 2) * s, (b.h + 2) * s);
      x.fillStyle = colour("W"); x.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
    }
    /** Fill `box` (world px) with the photo, cropped the way the page crops it. */
    function paintPhoto(x, m, box, s) {
      const cover = Math.max(box.w / m.w, box.h / m.h), sw = box.w / cover, sh = box.h / cover;
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      x.drawImage(m.el, (m.w - sw) / 2, (m.h - sh) / 2, sw, sh, box.x * s, box.y * s, box.w * s, box.h * s);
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
        paintPaper(x, boxOf(el), s);
        paintPhoto(x, m, box, s);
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

    /** `to` over `from`, a share of its pixels: a dither, so it stays in the pixel art's own colours. */
    function dissolve(from, to, share) {
      const out = layer(from.width, from.height), x = out.getContext("2d"), tile = layer(4, 4), t = tile.getContext("2d");
      [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].forEach((v, i) => { if ((v + 0.5) / 16 < share) t.fillRect(i % 4, i >> 2, 1, 1); });
      x.fillStyle = x.createPattern(tile, "repeat");
      x.fillRect(0, 0, out.width, out.height);
      x.globalCompositeOperation = "source-in"; x.drawImage(to, 0, 0);
      x.globalCompositeOperation = "destination-over"; x.drawImage(from, 0, 0);
      return out;
    }

    /* ---- the moving print: every set of photos in turn, over the party, as a GIF that loops ---- */
    /** What the frames show in each shot: one shot, or as many as the fullest frame has photos (ui.js, `sets`). */
    function shots() {
      const stacks = [...root.querySelectorAll(".print-stack")];
      if (!stacks.length) return [items()];
      const count = Math.max(...stacks.map((s) => s.children.length));
      return Array.from({ length: count }, (_, i) => stacks.map((s) => s.children[Math.min(i, s.children.length - 1)]));
    }
    const layer = (width, height) => { const c = document.createElement("canvas"); c.width = width; c.height = height; return c; };
    /**
     * A clip in frames. Its last `fade` frames turn into its first, so it goes round without a jump, and a round is `round` frames.
     * Null for a photo, or a clip too short to move.
     */
    function clipFrames(seconds) {
      const all = Math.floor((seconds - 0.05) * 10), fade = Math.min(FADE, all >> 2);
      return all >= 2 ? { fade, round: all - fade } : null;
    }
    /** Rejects when a photo cannot be read, or when the print is closed or changes shape meanwhile. `progress` gets 0 to 1. */
    async function moving(progress) {
      const { createGif } = await import("./gif.js");
      const s = GIF_SCALE, edge = PAPER * s, W = w * s + edge * 2, H = h * s + edge * 2, width = w, all = shots();
      const still = () => { if (stage.width !== width || !root.offsetWidth) throw new Error("the print changed"); };
      // Where everything is, read now: the page may move on while this works.
      const boxes = new Map(), pictures = new Map();
      for (const el of new Set(all.flat())) boxes.set(el, { paper: boxOf(el), photo: el.querySelector("img, video") && boxOf(el.querySelector("img, video")) });
      const letters = layer(w * s, h * s), top = layer(w * s, h * s), sky = layer(w * s, h * s), words = layer(w * s, h * s);
      paintFront(top.getContext("2d"), s);
      scaled(sky.getContext("2d"), s, paintSky);
      scaled(words.getContext("2d"), s, (x) => { paintStamp(x); paintTitle(x); });
      for (const [el, { photo }] of boxes) if (!photo) paintLetter(letters.getContext("2d"), el, s);
      await Promise.all([...boxes].filter(([, b]) => b.photo).map(async ([el, { photo }]) => {
        const m = await readable(el.querySelector("img, video")), clip = m.el instanceof HTMLVideoElement;
        if (clip) { const seeked = once(m.el, "seeked"); m.el.currentTime = 0.01; await seeked; }
        const face = layer(Math.round(photo.w * s), Math.round(photo.h * s)); // the photo, or the clip's first frame, at its size on the print
        paintPhoto(face.getContext("2d"), m, { x: 0, y: 0, w: photo.w, h: photo.h }, s);
        if (!clip) m.done();
        pictures.set(el, { ...m, clip: clip ? clipFrames(m.el.duration) : null, face });
      }));
      still();

      // Three seconds a shot, longer for a clip to play; two when there are many. Fifteen seconds in all at most.
      const base = all.length === 1 ? 40 : all.length <= 3 ? 30 : 20, most = Math.max(base, Math.floor(150 / all.length));
      const counts = all.map((shot) => Math.min(most, Math.max(base, ...shot.map((el) => pictures.get(el)?.clip?.round ?? 0))));
      const total = counts.reduce((a, b) => a + b, 0);
      const filmed = total + BLEND;
      while (reel.length < filmed) { still(); progress((reel.length / filmed) * 0.3); await new Promise((r) => setTimeout(r, FRAME_MS)); }
      const footage = reel.slice(-filmed);
      // The end of the film turns into the seconds just before its start, so the party goes round without a jump.
      const party = Array.from({ length: total }, (_, i) => { const late = i - (total - BLEND); return late < 0 ? footage[i + BLEND] : dissolve(footage[i + BLEND], footage[late], (late + 1) / (BLEND + 1)); });
      reel = []; // these copies are ours now

      const page = layer(W, H), x = page.getContext("2d", { willReadFrequently: true });
      const photo = new Uint8Array(W * H);
      for (const { photo: b } of boxes.values()) if (b) for (let y = Math.round(b.y * s); y < (b.y + b.h) * s; y++) photo.fill(1, (y + edge) * W + edge + Math.round(b.x * s), (y + edge) * W + edge + Math.round((b.x + b.w) * s));

      // When each frame of the print changes its photo. One that never does has no changes, and its clip must go round in `total`.
      const starts = counts.map((_, n) => counts.slice(0, n).reduce((a, b) => a + b, 0));
      const changes = all[0].map((_, slot) => all.flatMap((shot, n) => (shot[slot] !== all.at(n - 1)[slot] ? [{ el: shot[slot], at: starts[n] + slot * 2 }] : [])));
      const since = (at, from) => (at - from + total) % total;
      async function clipAt(m, x, box, frame) {
        const to = Math.max(0.01, frame / 10);
        if (Math.abs(m.el.currentTime - to) > 0.01) { const seeked = once(m.el, "seeked"); m.el.currentTime = to; await seeked; }
        paintPhoto(x, m, { x: 0, y: 0, w: box.w, h: box.h }, s);
      }
      /** The picture of `el` after `played` frames on show, or at `played` of the whole loop when it is `always` there. */
      async function pictureOf(el, played, always) {
        const m = pictures.get(el);
        if (!m.clip) return m.face;
        const { fade } = m.clip, x = m.face.getContext("2d"), box = boxes.get(el).photo;
        let round = m.clip.round, frame = played - fade;
        if (always) { // a whole number of rounds: a little faster or slower, and at most a little shorter
          const rounds = Math.ceil((0.8 * total) / round), speed = Math.min(1.25, (rounds * round) / total);
          round = (speed * total) / rounds; frame = played * speed;
        }
        if (frame < 0) { await clipAt(m, x, box, played); return m.face; } // the clip's own start, once
        frame %= round;
        await clipAt(m, x, box, frame + fade);
        const late = frame - (round - fade);
        if (late >= 0) { x.globalAlpha = (late + 1) / (fade + 1); await clipAt(m, x, box, late); x.globalAlpha = 1; }
        return m.face;
      }

      const gif = createGif(W, H, FRAME_MS);
      // The file opens on the first set at rest, because its first frame is the thumbnail. The change into that set closes the loop.
      const lead = all.length > 1 ? LEAD : 0;
      const runs = counts.map((count, n) => ({ from: starts[n] + (n ? 0 : lead), count: count - (n ? 0 : lead) }));
      if (lead) runs.push({ from: 0, count: lead });
      let made = 0;
      for (const { from, count } of runs) {
        const closing = made > 0 && from === 0;
        const scenes = [...party.slice(from, from + count), ...(made ? [] : party.slice(0, lead))].map((c) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data);
        await gif.shot(count, async (j) => {
          const at = from + j;
          still();
          x.setTransform(1, 0, 0, 1, 0, 0);
          x.fillStyle = colour("W"); x.fillRect(0, 0, W, H);
          x.translate(edge, edge);
          x.imageSmoothingEnabled = false;
          x.drawImage(sky, 0, 0);
          x.save(); x.scale(s, s); paintParty(x, party[at], 0); x.restore();
          x.drawImage(words, 0, 0);
          x.drawImage(letters, 0, 0);
          for (const [slot, cuts] of changes.entries()) {
            const now = cuts.length ? (cuts.findLast((c) => c.at <= at) ?? cuts.at(-1)) : { el: all[0][slot], at: 0 };
            const b = boxes.get(now.el), age = since(at, now.at);
            if (!b.photo) continue;
            const px = Math.round(b.photo.x * s), py = Math.round(b.photo.y * s);
            paintPaper(x, b.paper, s);
            if (cuts.length && age < FADE) { // the photo before it stays, still playing, until this one covers it
              const old = cuts.at(cuts.indexOf(now) - 1);
              x.drawImage(await pictureOf(old.el, since(at, old.at), false), px, py);
              x.globalAlpha = (age + 1) / (FADE + 1);
            }
            x.drawImage(await pictureOf(now.el, age, !cuts.length), px, py);
            x.globalAlpha = 1;
          }
          x.drawImage(top, 0, 0);
          progress(0.3 + (0.7 * (made + j)) / total);
          return x.getImageData(0, 0, W, H).data;
        }, photo, scenes, closing);
        made += count;
      }
      for (const m of pictures.values()) if (m.clip) m.done();
      return gif.finish();
    }

    return { start, stop, layout, picture, moving };
  };
})(window.HB);
