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
  const MIN_CELL = { tall: 56, wide: 40 }; // below this a face is too small for the print: the whole print gets smaller instead
  const SIDE = 270;          // css px for the buttons beside a tall print
  const PAPER = 3;           // the white edge of the print (.print in style.css draws it on the page)
  const GIF_SCALE = 3;       // px per world px in the moving print
  const FRAME_MS = 100;
  const LEAD = 12;           // frames a change of photos takes: four frames, one after another
  const FADE = 5;            // frames in which one photo turns into the next, and a clip's end into its start
  /* The saved video. A frame is 1080x1920 (tall) or 1920x1080 (wide), the sizes an Instagram story takes. The print is drawn at a whole
     number of frame px per world px, so its pixels stay hard, and sits where the apps leave the frame alone: `top` and `bottom` are the
     px they cover with their own buttons. The room around it is the card's own sky and ground. `rows` is the tallest print that fits
     (layout() keeps the print on screen to it, so the screen shows what the video shows): at 5 px a world px, the room less its paper edge. */
  const SHAPE = {
    tall: { w: 1080, h: 1920, top: 250, bottom: 340 },
    wide: { w: 1920, h: 1080, top: 50, bottom: 50 },
  };
  const ROWS = Object.fromEntries(Object.entries(SHAPE).map(([name, f]) => [name, Math.floor((f.h - f.top - f.bottom) / 5) - 2 * PAPER]));
  const VIDEO = { codec: "avc1.640029", bitrate: 10e6, megabytes: 14, fps: 30, seconds: 15, longest: 60, warm: 30 }; // H.264 High, level 4.1; 10 Mbit/s is the most it may use, and the file stays under 14 MB
  const SLOW = VIDEO.fps / 10; // video frames to a 100 ms frame of the loop
  const CHUNK = 30;            // video frames drawn by the party at one time, so the whole round is never held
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
    // a row with an accent over its letters (or a hook under them) is taller by those rows; one without is unchanged
    const rowHeight = (r) => { const e = font.extent(r.text, r.scale); return e.up + 5 * r.scale + e.down + 5; };
    const headHeight = () => HEAD_PAD + titleRows().reduce((sum, r) => sum + rowHeight(r), 0) + 3;

    /* ---- size: the largest at which the whole print is on the screen, in whole screen px per world px when that costs little ---- */
    const tallOf = (el) => el.getBoundingClientRect().height; // offsetHeight rounds, and half a pixel too much makes the print scroll
    function layout() {
      const tray = root.parentElement, dialog = root.closest("dialog");
      if (!tray.clientWidth) return;
      dpr = Math.max(1, window.devicePixelRatio || 1);
      w = stage.width;
      const side = w < 200 && window.innerWidth > window.innerHeight; // a tall print on a wide screen: the buttons go beside it (style.css)
      dialog.classList.toggle("is-side", side);
      const room = side ? window.innerWidth * 0.94 - SIDE : tray.clientWidth;
      const free = window.innerHeight * 0.96 - (side ? tray.offsetTop : tallOf(dialog) - tallOf(tray));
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
      const narrow = w < 200, room = Math.min(free / px, ROWS[narrow ? "tall" : "wide"]);
      const n = items().reduce((sum, el) => sum + (el.classList.contains("wide") ? 2 : 1), 0);
      const cols = narrow ? Math.min(n, 2) : n === 5 || n === 6 ? 3 : Math.min(n, 4), rows = Math.ceil(n / cols);
      // As wide as the row allows, but no taller than there is room for, so the title, the photos and the party show at once.
      const tall = Math.floor(((room - 8 - headHeight() - FOOT - GAP * (rows - 1)) / rows - 4) * 0.75) + 4;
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
      return tallOf(root) + 7 * px <= free;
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

    /* ---- on screen: the same loop as the saved file, from the same timetable and the same party film ---- */
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; // then the photos change with no fade, over a still party
    let base = null, baseWidth = 0, now = null; // `now`: the moment of the loop on screen, in frames
    /** The moment the party's film starts from. The screen and the file share it, so balloons and flames are in the same places. */
    function filmStart() {
      if (!base || baseWidth !== stage.width) { base = HB.game.filmBase(); baseWidth = stage.width; }
      return base;
    }
    /** Show moment `at` of the loop in the page's own photos and clips. */
    function showMoment({ all, changes, total }, at) {
      changes.forEach((cuts, slot) => {
        const { el, old, age } = onShow(cuts, all[0][slot], at, total);
        const fading = old && !reduced && age < FADE;
        for (const fig of cuts.length ? el.parentElement.children : [el]) {
          const under = fading && fig === old.el;
          fig.toggleAttribute("data-away", fig !== el);
          fig.toggleAttribute("data-under", !!under);
          fig.style.opacity = fig === el && fading ? (age + 1) / (FADE + 1) : "";
          const clip = fig.querySelector("video");
          if (!clip) continue;
          if (fig === el) playClip(clip, age, !cuts.length, total);
          else if (under) playClip(clip, since(at, old.at, total), false, total);
          else if (!clip.paused) clip.pause();
        }
      });
    }
    /** Keep a clip on the page at its moment. While its end turns into its start, its last picture lies over it and fades. */
    function playClip(clip, played, always, total) {
      const frames = clipFrames(clip.duration || 0);
      if (reduced || !frames || clip.readyState < 1) return; // with reduced motion it has its own controls
      const { time, late, speed } = clipMoment(frames, played, always, total), cover = clip.nextElementSibling;
      const to = (late ? late.time : time) / 10;
      if (late && cover.hidden && clip.readyState >= 2) {
        cover.width = clip.videoWidth; cover.height = clip.videoHeight;
        cover.getContext("2d").drawImage(clip, 0, 0);
        cover.hidden = false;
      }
      if (!late) cover.hidden = true;
      else cover.style.opacity = 1 - late.alpha;
      if (clip.playbackRate !== speed) clip.playbackRate = speed;
      if (!clip.seeking && Math.abs(clip.currentTime - to) > 0.25) clip.currentTime = to;
      if (clip.paused) clip.play().catch(() => {});
    }
    /** `from` is the moment to open on, for a preview that is painted again. Without it the loop opens where the file does. */
    function start(from = null) {
      stop();
      base = null;
      layout();
      let plan = timetable(shots(), secondsOf), known = "", began = null, drawn = -1;
      now = from === null ? plan.lead : from % plan.total;
      showMoment(plan, now);
      const tick = (ms) => {
        timer = requestAnimationFrame(tick);
        const lengths = [...root.querySelectorAll("video")].map((v) => v.duration || 0).join();
        if (lengths !== known) { known = lengths; plan = timetable(shots(), secondsOf); began = null; now %= plan.total; } // a clip's length arrived
        const watching = reduced && [...root.querySelectorAll("video")].some((v) => !v.paused);
        if (began === null || watching) began = ms - now * FRAME_MS;
        const frames = plan.total * SLOW, v = Math.floor(((ms - began) / 1000) * VIDEO.fps) % frames;
        if (back.width !== stage.width * k) { layout(); drawn = -1; } // the stage was resized
        if (v === drawn) return;
        drawn = v;
        now = v / SLOW;
        const [party] = HB.game.film(frames, TOP_ROWS, 1, 1 / VIDEO.fps, reduced ? 0 : v, filmStart());
        scaled(back.getContext("2d"), k, (x) => { paintParty(x, party, 0); paintStamp(x); paintTitle(x); }); // a tall stage reaches up behind the title
        showMoment(plan, now);
      };
      timer = requestAnimationFrame(tick);
    }
    function stop() {
      cancelAnimationFrame(timer);
      for (const clip of root.querySelectorAll("video")) clip.pause();
    }

    /* ---- the timetable of the loop, for the screen and the file ---- */
    const secondsOf = (el) => { const clip = el.querySelector("video"); return (clip && clip.duration) || 0; };
    const since = (at, from, total) => (at - from + total) % total;
    /**
     * `all` is what the frames show in each shot, and `seconds(el)` the length of a clip (0 for a photo). Three seconds a shot, longer for a
     * clip to play; two when there are many. Fifteen seconds in all at most. `changes` says for each frame of the print when it changes its
     * photo; one that never does has no changes, and its clip must go round in `total`.
     */
    function timetable(all, seconds) {
      const shot = all.length === 1 ? 40 : all.length <= 3 ? 30 : 20, most = Math.max(shot, Math.floor(150 / all.length));
      const counts = all.map((els) => Math.min(most, Math.max(shot, ...els.map((el) => clipFrames(seconds(el))?.round ?? 0))));
      const starts = counts.map((_, n) => counts.slice(0, n).reduce((a, b) => a + b, 0));
      const changes = all[0].map((_, slot) => all.flatMap((els, n) => (els[slot] !== all.at(n - 1)[slot] ? [{ el: els[slot], at: starts[n] + slot * 2 }] : [])));
      return { all, counts, starts, changes, total: counts.reduce((a, b) => a + b, 0), lead: all.length > 1 ? LEAD : 0 };
    }
    /** What one frame of the print shows at `at`: the item, for how many frames, and the one before it, which stays until this one covers it. */
    function onShow(cuts, only, at, total) {
      if (!cuts.length) return { el: only, age: at, old: null };
      const cutNow = cuts.findLast((c) => c.at <= at) ?? cuts.at(-1);
      return { el: cutNow.el, age: since(at, cutNow.at, total), old: cuts.at(cuts.indexOf(cutNow) - 1) };
    }
    /**
     * Where a clip is after `played` frames on show, or at `played` of the whole loop when it is `always` there. Times are in frames of the clip.
     * `late` is its start, drawn over its end with `alpha`.
     */
    function clipMoment(clip, played, always, total) {
      const { fade } = clip;
      let round = clip.round, frame = played - fade, speed = 1;
      if (always) { // a whole number of rounds: a little faster or slower, and at most a little shorter
        const rounds = Math.ceil((0.8 * total) / round);
        speed = Math.min(1.25, (rounds * round) / total);
        round = (speed * total) / rounds; frame = played * speed;
      }
      if (frame < 0) return { time: played, late: null, speed }; // the clip's own start, once
      frame %= round;
      const late = frame - (round - fade);
      return { time: frame + fade, late: late >= 0 ? { time: late, alpha: (late + 1) / (fade + 1) } : null, speed };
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
      const paper = boxOf(el), rule = parseFloat(getComputedStyle(el).lineHeight);
      paintPaper(x, paper, s);
      x.fillStyle = "rgba(255, 143, 177, 0.35)"; // the ruled lines of .reward-letter in style.css
      for (let y = rule; y <= paper.h * css; y += rule) x.fillRect(paper.x * s, (paper.y + (y - 1) / css) * s, paper.w * s, s / css);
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
    /* ---- the moving print: every set of photos in turn, over the party, as a loop ---- */
    /** What the frames show in each shot: one shot, or as many as the fullest frame has photos. A short last shot keeps the older photo in the frames it cannot fill. */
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
    /**
     * The print as a loop of `total` frames of 100 ms, `s` px a world px: it loads every photo and clip, and works out when each
     * frame of the print changes its photo. `paint(x, at, party)` draws the print at moment `at` (frames, so 1.5 is half way between two)
     * on `x`, whose origin is the print's top left. Rejects when a photo cannot be read, or when the print is closed or changes shape
     * meanwhile. `release()` lets go of the clips.
     */
    async function scene(s) {
      const edge = PAPER * s, width = w, all = shots();
      const still = () => { if (stage.width !== width || !root.offsetWidth) throw new Error("the print changed"); };
      // Where everything is, read now: the page may move on while this works.
      const boxes = new Map(), pictures = new Map(), lengths = new Map();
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
        if (!clip) m.done(); else lengths.set(el, m.el.duration);
        pictures.set(el, { ...m, clip: clip ? clipFrames(m.el.duration) : null, face });
      }));
      still();

      const { counts, starts, changes, total, lead } = timetable(all, (el) => lengths.get(el) ?? 0);
      async function clipAt(m, x, box, frame) {
        const to = Math.max(0.01, frame / 10);
        if (Math.abs(m.el.currentTime - to) > 0.01) { const seeked = once(m.el, "seeked"); m.el.currentTime = to; await seeked; }
        paintPhoto(x, m, { x: 0, y: 0, w: box.w, h: box.h }, s);
      }
      /** The picture of `el` after `played` frames on show, or at `played` of the whole loop when it is `always` there. */
      async function pictureOf(el, played, always) {
        const m = pictures.get(el);
        if (!m.clip) return m.face;
        const x = m.face.getContext("2d"), box = boxes.get(el).photo, { time, late } = clipMoment(m.clip, played, always, total);
        await clipAt(m, x, box, time);
        if (late) { x.globalAlpha = late.alpha; await clipAt(m, x, box, late.time); x.globalAlpha = 1; }
        return m.face;
      }
      async function paint(x, at, party) {
        x.imageSmoothingEnabled = false;
        x.drawImage(sky, 0, 0);
        x.save(); x.scale(s, s); paintParty(x, party, 0); x.restore();
        x.drawImage(words, 0, 0);
        x.drawImage(letters, 0, 0);
        for (const [slot, cuts] of changes.entries()) {
          const { el, old, age } = onShow(cuts, all[0][slot], at, total), b = boxes.get(el);
          if (!b.photo) continue;
          const px = Math.round(b.photo.x * s), py = Math.round(b.photo.y * s);
          paintPaper(x, b.paper, s);
          if (old && age < FADE) { // the photo before it stays, still playing, until this one covers it
            x.drawImage(await pictureOf(old.el, since(at, old.at, total), false), px, py);
            x.globalAlpha = (age + 1) / (FADE + 1);
          }
          x.drawImage(await pictureOf(el, age, !cuts.length), px, py);
          x.globalAlpha = 1;
        }
        x.drawImage(top, 0, 0);
      }
      const release = () => { for (const m of pictures.values()) if (m.clip) m.done(); };
      return { edge, boxes, counts, starts, total, still, paint, release, lead };
    }

    /** The loop as a GIF. Rejects like `scene`. `progress` gets 0 to 1. */
    async function moving(progress) {
      const { createGif } = await import("./gif.js");
      const s = GIF_SCALE, edge = PAPER * s, W = w * s + edge * 2, H = h * s + edge * 2;
      const sc = await scene(s), { boxes, counts, starts, total, still } = sc;
      // The party as a true cycle: frame `total` would be frame 0, so there is no seam to hide. The engine draws it, whole, now.
      const party = HB.game.film(total, TOP_ROWS, total, FRAME_MS / 1000, 0, filmStart());
      progress(0.3);

      const page = layer(W, H), x = page.getContext("2d", { willReadFrequently: true });
      const photo = new Uint8Array(W * H);
      for (const { photo: b } of boxes.values()) if (b) for (let y = Math.round(b.y * s); y < (b.y + b.h) * s; y++) photo.fill(1, (y + edge) * W + edge + Math.round(b.x * s), (y + edge) * W + edge + Math.round((b.x + b.w) * s));

      const gif = createGif(W, H, FRAME_MS);
      // The file opens on the first set at rest, because its first frame is the thumbnail. The change into that set closes the loop.
      const lead = sc.lead;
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
          await sc.paint(x, at, party[at]);
          progress(0.3 + (0.7 * (made + j)) / total);
          return x.getImageData(0, 0, W, H).data;
        }, photo, scenes, closing);
        made += count;
      }
      sc.release();
      return gif.finish();
    }

    /* ---- the same loop as an MP4 (video.js), in the shape on screen ---- */
    /**
     * What is round the print in the frame: the card's own sky above it and its own ground below it, and its
     * scenery turned over beside it. Only the scenery: a second copy of a party thing, or half of one, beside the paper would look like a fault. The print itself is drawn over it in every frame.
     * `at` is a world px grid of the whole frame; the print's content starts at (cx, cy).
     */
    function backdrop(f, s, cx, cy) {
      const gw = f.w / s, gh = f.h / s, g = layer(gw, gh), x = g.getContext("2d");
      x.imageSmoothingEnabled = false;
      x.fillStyle = sky[0]; x.fillRect(0, 0, gw, gh);
      for (let i = 0; i < (gw * cy) / 260; i++) { // the same still specks as the print's own sky
        x.fillStyle = i % 4 ? "rgba(255,249,235,.4)" : "rgba(255,249,235,.85)";
        x.fillRect((i * 73 + 17) % gw, (i * 41 + 7) % Math.max(1, cy - 2), 1, 1);
      }
      const base = layer(w, h), b = base.getContext("2d");
      paintSky(b); paintParty(b, HB.game.bareScene(), TOP_ROWS);
      x.drawImage(base, cx, cy);
      for (const [edge, flip] of [[cx, 0], [cx + w, 1]]) {
        x.save(); x.translate(edge + flip * w, cy); x.scale(-1, 1); x.drawImage(base, 0, 0); x.restore();
      }
      // the ground carries on to the bottom in the colour most of its last row has
      const last = x.getImageData(cx, cy + h - 1, w, 1).data, seen = new Map();
      for (let i = 0; i < last.length; i += 4) { const c = (last[i] << 16) | (last[i + 1] << 8) | last[i + 2]; seen.set(c, (seen.get(c) || 0) + 1); }
      const [ground] = [...seen].sort((a, b) => b[1] - a[1])[0];
      x.fillStyle = `#${ground.toString(16).padStart(6, "0")}`; x.fillRect(0, cy + h, gw, gh - cy - h);
      x.fillStyle = colour("W"); x.fillRect(cx - PAPER, cy - PAPER, w + 2 * PAPER, h + 2 * PAPER);
      const out = layer(f.w, f.h), o = out.getContext("2d");
      o.imageSmoothingEnabled = false;
      o.drawImage(g, 0, 0, f.w, f.h);
      return out;
    }
    /** Rejects when a photo cannot be read, when the browser cannot write the video, or when the print is closed or changes shape meanwhile. */
    async function video(progress) {
      const f = SHAPE[w < 200 ? "tall" : "wide"];
      const room = f.h - f.top - f.bottom;
      const s = Math.max(1, Math.min(6, Math.floor(f.w / (w + 2 * PAPER)), Math.floor(room / (h + 2 * PAPER))));
      const { createVideo } = await import("./video.js");
      const sc = await scene(s);
      try {
        const frames = sc.total * SLOW, roundS = sc.total / 10;
        // Whole rounds, as near 15 s as they come, and never more than a minute.
        const few = Math.max(1, Math.floor(VIDEO.seconds / roundS));
        const rounds = Math.max(1, [few, few + 1].filter((r) => r * roundS <= VIDEO.longest).sort((a, b) => Math.abs(a * roundS - VIDEO.seconds) - Math.abs(b * roundS - VIDEO.seconds))[0] ?? 1);
        const gw = f.w / s, gh = f.h / s, cx = Math.floor((gw - w) / 2);
        const cy = Math.floor((f.top + (room - (h + 2 * PAPER) * s) / 2) / s) + PAPER;
        const lead = sc.lead * SLOW; // the file opens on the first set at rest: its last frame leads into the change
        const from0 = filmStart(), film = (from, count) => HB.game.film(frames, TOP_ROWS, count, 1 / VIDEO.fps, from, from0);
        const back = backdrop(f, s, cx, cy);
        const bitrate = Math.min(VIDEO.bitrate, Math.floor((VIDEO.megabytes * 8e6) / (rounds * roundS)));
        const out = createVideo([f.w, f.h], { ...VIDEO, bitrate, warm: Math.min(VIDEO.warm, frames) }), x = out.canvas.getContext("2d", { alpha: false });
        progress(0.05);
        const warm = Math.min(VIDEO.warm, frames); // the end of the round comes first, for the encoder to warm up on (video.js)
        for (let v = -warm; v < frames; v += CHUNK) {
          const n = Math.min(CHUNK, frames - v), party = film((lead + v + frames) % frames, n);
          for (let k = 0; k < n; k++) {
            sc.still();
            x.setTransform(1, 0, 0, 1, 0, 0);
            x.drawImage(back, 0, 0);
            x.translate(cx * s, cy * s);
            await sc.paint(x, ((lead + v + k + frames) % frames) / SLOW, party[k]);
            await out.frame();
            progress(0.05 + (0.9 * (v + k + 1 + warm)) / (frames + warm));
          }
        }
        const blob = await out.finish(rounds);
        progress(1);
        return blob;
      } finally {
        sc.release();
      }
    }

    return { start, stop, layout, moving, video, at: () => now };
  };

  /** Whether this browser can write H.264 at the size of both videos, asked without loading the video maker. */
  HB.canMakeVideo = async function () {
    try {
      if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return false;
      const check = ({ w, h }) => VideoEncoder.isConfigSupported({ codec: VIDEO.codec, width: w, height: h, bitrate: VIDEO.bitrate, framerate: VIDEO.fps, avc: { format: "avc" } });
      return (await Promise.all(Object.values(SHAPE).map(check))).every((r) => r.supported);
    } catch { return false; }
  };
})(window.HB);
