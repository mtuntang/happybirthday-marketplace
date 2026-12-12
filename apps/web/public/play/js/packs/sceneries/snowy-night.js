/* ==========================================================================
   SCENERY PACK: snowy-night
   A quiet snowy night, dressed for the occasion (see `moods`). Value structure:
   a dark, calm sky (4 wide bands, 2 px dither only at the seams), far and near
   hills that step lighter toward you, and a MID-value moonlit shadow-snow play
   ground, so the cream characters, cakes and presents are the lightest things
   in the frame. Cottages and pines live on the far hills, behind the horizon,
   and clear of the tree (left) and the table (right). Ambient motion is sparse
   and slow. The moon has a click gag, like the sun's.
   A scenery may ADD palette keys, never redefine a base one (see packs.js).

   MATERIAL: snow. Every step leaves a blue print that fades over ~20 s; whatever drops
   sinks a couple of px and gets a little snow rim; sound is muffled (low-pass 1800 Hz,
   quieter); candle smoke turns into slow flakes; a dig turns up a buried mitten, an
   acorn or a frozen berry; footsteps crunch softly; and the hero (and the partner)
   puff a breath of cold air every few seconds. Shape of `material`: see meadow.js.

   `create(env)` returns this scenery's runtime for one card; `env` is the
   engine's view of the world (sizes, helpers, and the effects it can fire).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* sleepy moon, 12x12: closed eyes, blush, lit from the top-left */
  const MOON = [
    "....KKKK....",
    "..KKWWYYKK..",
    ".KWWYYYYYYOK",
    "KWWYOOYYYYOK",
    "KWYOOYYYYYOK",
    "KYYKKYYKKYOK",
    "KYpYYYYYYpOK",
    "KYYYYKKYYYOK",
    "KYYYYYYYYOOK",
    ".KYYYYYYOOOK",
    "..KKOOOOKK..",
    "....KKKK....",
  ];
  /* secret: the moon puts on a nightcap (drawn over its top) */
  const NIGHTCAP = [
    "......KWK.",
    "....KKRRK.",
    "..KKRRRRK.",
    ".KRRRRRmK.",
    "KWWWWWWWWK",
  ];
  /* u = dim moonlit snow (not the cream W, which belongs to the characters) */
  const COTTAGE = [
    "...KK....",
    "..KuuK.K.",
    ".KuuuuKDK",
    "KuuvuuvKK",
    "KKKKKKKKK",
    ".KPPPPPK.",
    ".KPYYPPK.",
    ".KPYYPmK.",
    ".KKKKKKK.",
  ];
  const PINE = [
    "...K...",
    "..KuK..",
    "..KeK..",
    ".KeueK.",
    ".KeeeK.",
    "KeueeeK",
    "KeeeeeK",
    "KKKeKKK",
    "...K...",
  ];
  const HEART = ["..#.#..", ".#####.", ".#####.", "..###..", "...#..."]; // sky heart, 7x5, '#' = filled

  /* things buried in the snow (a dig turns one up) */
  const MITTEN = [
    "..KKK..",
    ".KRRRK.",
    "KKRRRK.",
    "KRRRRK.",
    ".KKRRK.",
    "..KmmK.",
    "..KWWK.",
    "..KKKK.",
  ];
  const ACORN = [
    "..K..",
    ".KPK.",
    "KPPPK",
    "KYOOK",
    ".KOK.",
    "..K..",
  ];
  const BERRY = [
    ".KGK.",
    "KmCmK",
    "KmmmK",
    ".KmK.",
  ];
  const LOOT = [
    { sprite: MITTEN, name: "MITTEN" },
    { sprite: ACORN, name: "ACORN" },
    { sprite: BERRY, name: "FROZEN BERRY" },
  ];
  const FOUND = [{ freq: 784, dur: 0.07, type: "triangle", vol: 0.1 }, { freq: 1175, dur: 0.1, type: "triangle", vol: 0.1, at: 0.07 }];

  /* Per-occasion dressing. Pure data: the code below reads it, never branches on ids.
     colours: sky[4] dark->light, far/near hills (+ rim = lit top edge), gnd/gnd2 play ground
     (+ gndRim), shadow under the character, glint (specks), wire, star (dim), halo (moon ring).
     decor: "bunting" | "lights" | "fairy"; bulbs colour the lights; glow = warm window spill;
     pineStar = a gold star on some pines; hearts = hearts among the stars.
     ambient: list of { kind: snow|confetti|petals|fireflies, per: LW/per far, nearPer: LW/nearPer in front }. */
  const MOODS = {
    default: {
      colors: { sky0: "#b2b8e8", sky1: "#c3c7ec", sky2: "#d4d5f0", sky3: "#e3ddf2", far: "#b9bde6", farRim: "#d6d8f2",
        near: "#b0b8e4", nearRim: "#d0d6f4", gnd: "#8c9ad0", gnd2: "#7f8ec6", gndRim: "#c4ccf0", shadow: "#5c669f",
        glint: "#d2daf6", wire: "#8f94cc", star: "#f1f1fb", halo: "#c9c7ee", snow: "#e6eaf9" },
      decor: "lights", bulbs: ["R", "Y", "G", "S", "p"], glow: false, pineStar: false, hearts: 0, stars: 1,
      ambient: [{ kind: "snow", colors: ["snow", "W"], per: 15, nearPer: 55 }],
    },
    birthday: { // a bright little party under the moon: bunting, confetti
      colors: { sky0: "#a9c3ee", sky1: "#bdd2f2", sky2: "#d0e0f5", sky3: "#e2eaf6", far: "#b3c7ec", farRim: "#d3e0f6",
        near: "#aec2e8", nearRim: "#cddcf5", gnd: "#869fd0", gnd2: "#7a94c6", gndRim: "#c0d2f1", shadow: "#566fa4",
        glint: "#d0def6", wire: "#8aa0d0", star: "#eef3fc", halo: "#c4d4f0", snow: "#e3ebf9" },
      decor: "bunting", bulbs: ["p", "Y", "S", "G", "O", "R"], glow: false, pineStar: false, hearts: 0, stars: 1,
      ambient: [{ kind: "confetti", colors: ["Y", "p", "S", "G", "O", "R"], per: 15, nearPer: 70 }],
    },
    christmas: { // cozy: string lights, warm windows, gold-starred pines, quiet snow
      colors: { sky0: "#a3b0e2", sky1: "#b6c0e8", sky2: "#c9d0ee", sky3: "#dcdcf0", far: "#a9b6e0", farRim: "#ccd5f0",
        near: "#a2b0dc", nearRim: "#c2cfee", gnd: "#7f94c8", gnd2: "#7388be", gndRim: "#b8c8ea", shadow: "#50639b",
        glint: "#cdd8f4", wire: "#8696c8", star: "#eef1fb", halo: "#bfc9ee", snow: "#e0e7f8" },
      decor: "lights", bulbs: ["R", "Y", "G", "R", "Y", "G"], glow: true, pineStar: true, hearts: 0, stars: 1,
      ambient: [{ kind: "snow", colors: ["snow", "snow", "W"], per: 16, nearPer: 60 }],
    },
    anniversary: { // dusk: plum sky with a rose horizon, fairy lights, hearts, petals, fireflies
      colors: { sky0: "#b7aee4", sky1: "#cdb5e4", sky2: "#e5c0e0", sky3: "#f5d2dc", far: "#bfaee0", farRim: "#e0cdea",
        near: "#b8aade", nearRim: "#dccdf0", gnd: "#968ac9", gnd2: "#8a7ebf", gndRim: "#cdbff0", shadow: "#62578f",
        glint: "#e2d6f6", wire: "#a58ac0", star: "#fbf1f8", halo: "#e6bcdc", snow: "#ece2f8", heart: "#ef9fc2" },
      decor: "fairy", bulbs: ["Y", "W", "p", "Y"], glow: true, pineStar: false, hearts: 4, stars: 0.5,
      ambient: [
        { kind: "petals", colors: ["p", "m", "R"], per: 24, nearPer: 90 },
        { kind: "fireflies", colors: ["Y"], per: 26 },
      ],
    },
  };

  const key = (mood, name) => `sn-${mood}-${name}`;
  const PALETTE = { u: "#dfe2f6", v: "#aab0e0", e: "#6aa59a", "sn-print": "#6674b4" }; // sprite keys; the ramps below are per mood
  for (const [id, m] of Object.entries(MOODS)) for (const [name, hex] of Object.entries(m.colors)) PALETTE[key(id, name)] = hex;

  HB.packs.sceneries["snowy-night"] = {
    id: "snowy-night",
    sprites: { moon: MOON, nightcap: NIGHTCAP, cottage: COTTAGE, pine: PINE },
    moods: MOODS,
    palette: PALETTE,
    skyTop: key("default", "sky0"),   // create() re-points these at the card's mood
    label: "snowy cottages under a sleepy moon", // for the stage's screen-reader label
    ground: "snow",       // what a tap on the floor lands on, for hints
    shadow: key("default", "shadow"),
    tapSpark: key("default", "glint"),
    hint: "Psst... the moon is sleepy",

    // the ground is snow: it keeps every print for a while, swallows what falls, muffles sound, turns candle smoke into flakes
    material: {
      id: "snow",
      prints: "keep",
      printColor: "sn-print", // a mid-value blue, darker than every mood's snow so a print reads
      printFadeS: 20,
      fall: "sink",
      sound: { lowpass: 1800, gain: 0.6 },
      smoke: { kind: "flake", colors: ["W", "W", "g", "S"] },
      colors: ["W", "g", "B"], // the spray of a dig
      dig(env) {
        const loot = env.pick(LOOT);
        return { sprite: loot.sprite, name: loot.name, sound: FOUND };
      },
    },

    create(env) {
      const self = HB.packs.sceneries["snowy-night"];
      const { draw, dot, rand, seeded, REDUCED, state } = env;
      const moodId = MOODS[env.occasion] ? env.occasion : "default";
      const M = MOODS[moodId];
      const C = (name) => key(moodId, name);
      self.skyTop = C("sky0"); self.shadow = C("shadow"); self.tapSpark = C("glint");
      const col = (c) => (M.colors[c] ? C(c) : c); // a mood colour name or a base palette key

      let parts = [], stars = [], bulbs = [];
      const moon = { x: 0, y: 20 };
      let moonClicks = 0, moonCool = false;
      let breathT = 2 + rand(0, 2), breathP = 3.5 + rand(0, 2), lastCrunch = -1;
      const rims = []; // snow settling round what dropped: { x, w, t }

      /* soft crunch under every foot (and a squashier one when a hopper lands) */
      env.on("step", (e) => {
        const t = state.t;
        if (t - lastCrunch < 0.09) return;
        lastCrunch = t;
        const q = e.who === "partner" ? 0.7 : 1;
        env.sfx.play([
          { noise: true, freq: (e.hop ? 700 : 1100) + (e.foot ? 250 : 0), dur: e.hop ? 0.07 : 0.05, vol: (e.hop ? 0.08 : 0.05) * q, q: 1.4 },
          { noise: true, freq: 1700 - (e.foot ? 300 : 0), dur: 0.03, vol: 0.03 * q, q: 2, at: 0.025 },
        ]);
      });

      /* what drops gets a little snow rim once it has sunk in (the engine sinks it; this is the snow on top) */
      env.on("drop", (e) => {
        const it = e.item;
        if (!it || !it.sprite) return; // confetti has no sprite: it just goes into the snow
        rims.push({ x: it.x, w: it.sprite[0].length, t: state.t });
        if (rims.length > 12) rims.shift();
      });

      /* a breath of cold air from an animal's mouth, drifting the way it faces */
      function breath(a) {
        const CH = HB.pack.character, A = CH.anchors, f = a.facing;
        const mx = a.x + (f > 0 ? A.mouth.right : A.mouth.left) + f, my = a.y + CH.face.mouth.y + 1;
        for (let k = 0; k < 2; k++) {
          env.particles.push({ kind: "puff", x: mx + f * k * 2, y: my - k, vx: f * (7 + k * 3), vy: -3 - k, g: 0, drag: 1.4, life: 0.9 + k * 0.25, max: 1.15, color: k ? "C" : "W" });
        }
      }

      function wireY(x) {
        const half = env.LW / 2, u = (x - half) / half;
        return Math.round(3 + 13 * (1 - u * u));
      }

      /* Called on every resize, after the engine has laid out its own parts.
         Keeps the particles' places so nothing jumps when the window changes. */
      function layout() {
        const LW = env.LW, SKY = env.SKY, GROUND = env.GROUND;
        moon.x = Math.round(LW * 0.8); moon.y = 20;

        const r = seeded(11);
        const prev = parts.map((p) => [p.x, p.y]);
        parts = [];
        for (const a of M.ambient) {
          const n = Math.round(LW / a.per) + (a.nearPer ? Math.round(LW / a.nearPer) : 0);
          for (let i = 0; i < n; i++) {
            const near = !!a.nearPer && i >= Math.round(LW / a.per);
            const p = { kind: a.kind, near, ph: r() * 6, col: col(a.colors[Math.floor(r() * a.colors.length)]),
              x: r() * LW, y: -SKY + r() * (GROUND + SKY), vy: (near ? 9 : 4) + r() * 4, sway: 2 + r() * 3, rest: GROUND - 4 + r() * 10 };
            if (a.kind === "petals") { p.vy *= 0.8; p.sway += 3; }
            if (a.kind === "fireflies") { p.y = 52 + r() * 38; p.sway = 3 + r() * 3; }
            parts.push(p);
          }
        }
        parts.forEach((p, i) => { if (prev[i]) { p.x = prev[i][0]; p.y = prev[i][1]; } });

        const rs = seeded(5);
        stars = Array.from({ length: 8 }, () => ({ x: Math.floor(rs() * LW), y: 3 + Math.floor(rs() * 38), ph: rs() * 6 }));
        // keep clear of the wire and moon
        stars = stars.filter((s) => Math.abs(s.y - wireY(s.x)) > 4 && Math.hypot(s.x - moon.x - 6, s.y - moon.y - 6) > 16);

        makeBulbs();
      }
      function makeBulbs() {
        bulbs = [];
        const step = M.decor === "fairy" ? 11 : M.decor === "lights" ? 8 : 6;
        for (let x = 4, i = 0; x < env.LW - 3; x += step, i++) bulbs.push({ x, y: wireY(x), col: M.bulbs[i % M.bulbs.length], i });
      }

      /* Paints the static background into `b`, an LW x LH 2d context. */
      function bake(b) {
        const { LW, LH, GROUND } = env;
        const r = seeded(42);

        // sky: four wide bands; the only dither is a 2 px checker at each seam
        const edges = [0, 20, 40, 58];
        for (let y = 0; y < GROUND; y++) {
          for (let x = 0; x < LW; x++) {
            let i = 0;
            for (let k = 1; k < edges.length; k++) if (y >= edges[k]) i = k;
            let c = i;
            const nxt = edges[i + 1];
            if (nxt !== undefined && y === nxt - 1 && ((x + y) & 1) === 0) c = i + 1;
            dot(b, x, y, C("sky" + c));
          }
        }

        // stars: a quiet scatter of dim single pixels, fewer toward the horizon
        for (let i = 0; i < (LW / 7) * M.stars; i++) {
          const x = Math.floor(r() * LW), y = Math.floor(r() * 44);
          if (Math.abs(y - wireY(x)) > 3) dot(b, x, y, C("star"));
        }
        // hearts among the stars (anniversary)
        for (let i = 0; i < M.hearts; i++) {
          const hx = Math.round(LW * (0.12 + 0.2 * i + (i % 2) * 0.04)), hy = 22 + (i % 2) * 9 + Math.round(r() * 4);
          if (Math.hypot(hx - moon.x - 6, hy - moon.y - 6) < 16) continue;
          HEART.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) if (row[xx] === "#") dot(b, hx + xx, hy + yy, C("heart")); });
        }

        // secret aurora, drawn into the sky before the hills cover its feet
        if (moonCool) {
          const ribbons = [
            { y0: 10, amp: 7, k: 0.045, ph: 1, cols: ["L", "G", "T"] },
            { y0: 26, amp: 5, k: 0.06, ph: 3.5, cols: ["S", "B", "D"] },
          ];
          for (const rb of ribbons) {
            for (let x = 0; x < LW; x++) {
              const base = rb.y0 + rb.amp * Math.sin(x * rb.k + rb.ph) + 3 * Math.sin(x * 0.11 + rb.ph);
              for (let k = 0; k < 9; k++) {
                if ((((Math.round(base) + k) & 1) === (x & 1)) && k < 8) dot(b, x, Math.round(base) + k, rb.cols[Math.min(2, Math.floor(k / 3))]);
              }
            }
          }
        }

        // far hills: a dark silhouette with a thin moonlit rim. Cottages and pines sit on it, behind the
        // horizon, clear of the tree (left) and the table (right).
        const farY = (x) => Math.round(72 + 4 * Math.sin(x * 0.045 + 0.5) + 2 * Math.sin(x * 0.11));
        for (let x = 0; x < LW; x++) for (let y = farY(x); y < GROUND; y++) dot(b, x, y, y === farY(x) ? C("farRim") : C("far"));
        const cottages = [0.4, 0.62, 0.87];
        cottages.forEach((f, i) => {
          const hx = Math.round(LW * f + (i - 1) * 3);
          draw(b, COTTAGE, hx - 4, farY(hx + 4) - 7);
          if (M.glow) { // warm light spilling onto the snow below the door
            const cy = farY(hx + 4) - 7;
            for (let x = hx - 3; x <= hx + 3; x++) { dot(b, x, cy + 9, ((x + cy) & 1) ? "#f0b98a" : C("far")); }
            for (let x = hx - 1; x <= hx + 1; x += 2) dot(b, x, cy + 10, "#b07a6a");
          }
        });
        const pines = [0.3, 0.46, 0.52, 0.7, 0.76, 0.94];
        pines.forEach((f, i) => {
          if (LW < 150 && i % 2) return;
          const px = Math.round(LW * f);
          draw(b, PINE, px, farY(px + 3) - 7);
          if (M.pineStar && i % 2 === 0) dot(b, px + 3, farY(px + 3) - 8, "Y");
        });
        // near hills, a step lighter
        const nearY = (x) => Math.round(84 + 3 * Math.sin(x * 0.06 + 2) + 1.5 * Math.sin(x * 0.17));
        for (let x = 0; x < LW; x++) {
          const ny = nearY(x);
          for (let y = ny; y < GROUND; y++) dot(b, x, y, y === ny ? C("nearRim") : C("near"));
        }
        // play ground: mid-value moonlit shadow snow, lit top edge, one soft seam lower down
        for (let y = GROUND; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            let c = "gnd";
            if (y === GROUND) c = "gndRim";
            else if (y >= GROUND + 12) c = "gnd2";
            else if (y === GROUND + 11 && ((x + y) & 1) === 0) c = "gnd2";
            dot(b, x, y, C(c));
          }
        }
        // a few glints and little drifts, sparse
        for (let i = 0; i < LW / 14; i++) {
          const x = Math.floor(r() * LW), y = GROUND + 2 + Math.floor(r() * 16);
          if (r() < 0.5) dot(b, x, y, C("glint"));
          else { dot(b, x, y, C("gnd2")); dot(b, x + 1, y, C("gnd2")); dot(b, x + 2, y, C("gnd2")); }
        }
        // the wire (lights or bunting hang from it)
        for (let x = 0; x < LW; x++) dot(b, x, wireY(x), C("wire"));
        if (M.decor === "bunting") {
          makeBulbs();
          bulbs.forEach((l) => {
            const c = l.col;
            for (let dx = -1; dx <= 1; dx++) { dot(b, l.x + dx, l.y + 1, c); dot(b, l.x + dx, l.y + 2, c); }
            dot(b, l.x, l.y + 3, c);
          });
        }
      }

      /* Drift. Only called when the player has not asked for reduced motion. */
      function update(dt) {
        const { LW, SKY, GROUND } = env;
        breathT -= dt;
        if (breathT <= 0) { breathT = 3 + rand(0, 2.5); if (env.hero.state !== "sleep") breath(env.hero); }
        const pn = env.partner;
        if (pn && pn.present) { breathP -= dt; if (breathP <= 0) { breathP = 3.5 + rand(0, 2.5); if (pn.state !== "sleep") breath(pn); } }
        for (const p of parts) {
          p.ph += dt;
          if (p.kind === "fireflies") {
            p.x += Math.cos(p.ph * 0.6) * p.sway * dt;
            p.y = Math.max(50, Math.min(92, p.y + Math.sin(p.ph * 0.45) * 3 * dt));
          } else {
            p.y += p.vy * dt;
            p.x += Math.cos(p.ph) * p.sway * dt;
            if (p.y > (p.near ? GROUND + 14 : p.rest)) { p.y = -SKY - 2; p.x = rand(0, LW); }
          }
          if (p.x < -2) p.x = LW + 1;
          if (p.x > LW + 2) p.x = -1;
        }
      }

      function particle(ctx, p, t) {
        const x = Math.round(p.x), y = Math.round(p.y);
        if (p.kind === "confetti") {
          if (Math.sin(p.ph * 3) > 0) { dot(ctx, x, y, p.col); dot(ctx, x + 1, y, p.col); }
          else { dot(ctx, x, y, p.col); dot(ctx, x, y + 1, p.col); }
        } else if (p.kind === "petals") {
          dot(ctx, x, y, p.col); dot(ctx, x + 1, y + (Math.sin(p.ph * 2) > 0 ? 0 : 1), p.col);
        } else if (p.kind === "fireflies") {
          const on = REDUCED || Math.sin(p.ph * 1.6) > -0.2;
          dot(ctx, x, y, on ? p.col : C("glint"));
          if (on) { dot(ctx, x - 1, y, C("glint")); dot(ctx, x + 1, y, C("glint")); }
        } else dot(ctx, x, y, p.col);
      }

      // behind everything: a few twinkling stars, the moon in its ring, far ambient
      function drawBack(ctx, t) {
        for (const s of stars) {
          const bright = REDUCED || Math.sin(t * 1.3 + s.ph) > 0.1;
          dot(ctx, s.x, s.y, "W");
          if (bright) { dot(ctx, s.x - 1, s.y, C("glint")); dot(ctx, s.x + 1, s.y, C("glint")); dot(ctx, s.x, s.y - 1, C("glint")); dot(ctx, s.x, s.y + 1, C("glint")); }
        }
        const mx = moon.x + 6, my = moon.y + 6;
        for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
          const d = Math.hypot(x + 0.5, y + 0.5);
          if (d > 7 && d < 9.4 && (x + y) % 2 === 0) dot(ctx, mx + x - 0.5, my + y - 0.5, C("halo"));
        }
        draw(ctx, MOON, moon.x, moon.y);
        if (moonCool) draw(ctx, NIGHTCAP, moon.x + 1, moon.y - 4);
        for (const p of parts) if (!p.near) particle(ctx, p, t);
      }

      // the lights: bulbs hang from the wire and twinkle gently (a bit faster at a party)
      function drawMid(ctx, t) {
        if (M.decor === "bunting") return; // flags are baked
        const rate = state.partyT > 0 ? 4 : 1.2;
        for (const l of bulbs) {
          const on = REDUCED ? l.i % 2 === 0 : Math.floor(t * rate + l.i * 0.7) % 3 !== 0;
          dot(ctx, l.x, l.y + 1, on ? l.col : C("wire"));
          dot(ctx, l.x, l.y + 2, on ? l.col : C("wire"));
          if (on) dot(ctx, l.x - 1, l.y + 2, "W");
        }
      }

      // in front of the party: the few specks nearest to you
      function drawFront(ctx, t) {
        for (const p of parts) if (p.near) particle(ctx, p, t);
        // snow drifting over the foot of what dropped: grows in as the thing sinks, melts away after a while
        for (let i = rims.length - 1; i >= 0; i--) {
          const r = rims[i], age = state.t - r.t;
          if (age > 12) { rims.splice(i, 1); continue; }
          if (age < 0.3 || (age > 10 && Math.floor(age * 6) % 2)) continue;
          const y = env.FEET, lit = C("snow");
          for (let x = 0; x < r.w; x++) dot(ctx, r.x + x, y - 1, x < r.w / 2 ? "W" : lit);
          if (age >= 0.8) {
            for (let x = -1; x <= r.w; x++) dot(ctx, r.x + x, y, x < r.w / 2 ? lit : C("glint"));
            for (let x = 1; x < r.w - 1; x += 2) dot(ctx, r.x + x, y - 2, "W");
          } else {
            for (let x = 0; x < r.w; x++) dot(ctx, r.x + x, y, lit);
          }
        }
      }

      function clickMoon() {
        moonClicks++;
        env.sfx.twinkle();
        for (let k = 0; k < 6; k++) env.particles.push({ kind: "pix", layer: "sky", x: moon.x + 6, y: moon.y + 6, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: 2, life: 0.6, max: 0.6, color: env.pick(["W", "C", "S"]) });
        if (moonClicks < 3) { env.floatText(moonClicks === 1 ? "SHHH..." : "5 MORE MINUTES", moon.x + 6, moon.y + 14, "C"); return; }
        if (!moonCool) {
          moonCool = true;
          env.rebake(); // paints the aurora in
          env.floatText("SWEET DREAMS!", moon.x + 6, moon.y + 14, "C");
          env.burst(moon.x + 6, moon.y + 6, 30, { colors: ["W", "C", "S", "L"] });
        }
      }

      /* A tap at world (x, y). Returns true when the scenery used it. */
      function click(x, y) {
        if (!env.inBox(x, y, moon.x - 3, moon.y - 3, 18, 18)) return false;
        clickMoon();
        return true;
      }

      return { layout, bake, update, drawBack, drawMid, drawFront, click };
    },
  };
})(window.HB);
