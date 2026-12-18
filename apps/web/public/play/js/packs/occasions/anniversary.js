/* ==========================================================================
   OCCASION PACK: anniversary
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The mechanics (presents, candles, the flyby) live
   in the engine; this pack dresses them and owns two mini games of its own:
   LOVE LANTERNS (a basket of paper lanterns that warm the sky) and ROSE
   GARDEN (seven flower pots that bloom into a heart). See birthday.js for the Game shape.
   Copy that names the character takes it as `c` (see the character pack).
   Here the age is the number of years together.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* tiny top hat, 6 wide and 8 tall like every hat, so it fits between a bunny's ears */
  const HAT = [
    ".KKKK.",
    "KDDDPK",
    "KDDDPK",
    "KDDDPK",
    "KpppmK",
    "KDDDPK",
    "KDDDPK",
    "KKKKKK",
  ];
  /* flower crown: a pink and a white blossom on a leafy band */
  const CROWN = [
    "..p..W..",
    ".pYp.WYW",
    "..p.L.W.",
    "KGLGGLGK",
    ".KGGGGK.",
    "..KKKK..",
  ];
  /* candle: 'a' stripe colour is swapped per candle. Solid on the left so it reads against a white tier. */
  const CANDLE = ["aW", "aa", "aW", "aa", "aW", "aa"];
  /* 4-wide flame centred over a 2-wide candle; 3 flicker frames. Only the base row is 4 wide, so
     candles standing three pixels apart keep their flames apart. */
  const FLAME = [
    [".Y..", ".YY.", ".WW.", "OWWO", ".OO."],
    ["..Y.", ".YY.", ".WW.", "OWWO", ".OO."],
    ["..Y.", ".YW.", ".WW.", "OYWO", ".OO."],
  ];

  /* Wedding cake, 32 x 26: a tall stepped silhouette (the birthday cake is one wide drum). A wide
     bottom tier with a pearl border and pink swags, a much narrower top tier with a ribbon, and a
     sugar heart on top. The bottom tier's top surface is a two-row ledge (rows 18-19) on each side
     of the top tier, 9 px wide: the candles stand there, flanking the tower, so the heart, both
     tiers and every flame stay apart. Built from rows so the right-edge shading stays exact:
     light from the top-left, the last two columns of every tier row but the top surface in shadow. */
  const CAKE_W = 32, CAKE_H = 26, LEDGE = 18, TOP_X = 10, TOP_W = 12;
  const SHADE = { W: "g", p: "m", Y: "O", R: "P", O: "R" };
  const HEART_TOPPER = [
    ".KKK..KKK.",
    "KpWpKKpppK",
    "KpWppppppK",
    "KppppppmmK",
    ".KppppmmK.",
    "..KppmmK..",
    "...KmmK...",
  ];
  function buildCake() {
    const grid = Array.from({ length: CAKE_H }, () => Array(CAKE_W).fill("."));
    // a tier is an outline box; `rows` fill its inside, rows before `lit` get no shadow
    const tier = (x0, y0, inner, rows, lit = 0) => {
      const x1 = x0 + inner + 1, y1 = y0 + rows.length + 1;
      for (let x = x0 + 1; x < x1; x++) { grid[y0][x] = "K"; grid[y1][x] = "K"; }
      rows.forEach((row, i) => {
        const y = y0 + 1 + i;
        grid[y][x0] = "K"; grid[y][x1] = "K";
        row.split("").forEach((ch, j) => {
          const shaded = i >= lit && j >= inner - 2;
          grid[y][x0 + 1 + j] = shaded ? SHADE[ch] || ch : ch;
        });
      });
    };
    const rep = (unit, n) => unit.repeat(n);
    tier(TOP_X, 7, TOP_W - 2, [
      rep("W", 10),                              // top surface
      rep("gW", 5),                              // pearl border
      rep("W", 10),
      rep("W", 10),
      rep("W", 10),
      rep("W", 10),
      rep("W", 10),
      rep("p", 10),                              // pink ribbon where the tier meets the ledge
      rep("m", 10),
    ], 1);
    tier(0, 17, 30, [
      rep("W", 30),                              // the ledge the candles stand on (two rows deep)
      rep("W", 30),
      rep("gW", 15),                             // pearl border
      "W" + rep("WpppppW", 4) + "W",             // pink swags, four of them
      "W" + rep("WWpppWW", 4) + "W",
      "W" + rep("WWWpWWW", 4) + "W",
      rep("W", 30),
    ], 2);
    // the heart on its pick, centred on the top tier and resting on its rim
    HEART_TOPPER.forEach((row, r) => row.split("").forEach((ch, c) => { if (ch !== ".") grid[r][TOP_X + 1 + c] = ch; }));
    return grid.map((r) => r.join(""));
  }
  const CAKE = buildCake();
  // a doily-edged plate, 34 wide, a little wider than the bottom tier
  const PLATE = ["K" + "W".repeat(32) + "K", ".K" + "gW".repeat(15) + "K."];

  /* Biplane, side view facing RIGHT (40x15): two cream wings with rose bands, a pilot
     with a streaming scarf, a heart on the fuselage and a spinning prop at the nose.
     The tow rope ties on at the tail (left edge, row 8). */
  const BIPLANE = [
    "............KKKKKKKKKKKKKKKKKKKK........",
    "...........KWWppWWWWppWWWWppWWWgK.......",
    "...KWK......KKKKKKKKKKKKKKKKKKKK........",
    "...KWWW........K......KKK...K.........K.",
    "...KpWgK.......Km....KWWWK..K.........g.",
    "...KWWgK.......K.pmpmKpWKK..K.........g.",
    "...KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.g.",
    "KKKKKWWWWWWWWWWWWRWRWWWWWWWWWWWWWKYYK.g.",
    "KKWWWgggWppppppppRRRpppppppppppppKOOKKg.",
    "..KKKKKKggggggggggRggggggggggggggKOOK.g.",
    "........KKKKKKKKKKKKKKKKKKKKKKKKKKKKK.g.",
    "...........KWWppWWWWppWWWWppWWgK......g.",
    "............KKKKKKKKKKKKKKKKKKK.......g.",
    "......................KKKK............K.",
    "......................KggK..............",
  ];

  /* ==========================================================================
     MINI GAMES only this occasion has (see the header of birthday.js for the Game shape)
     ========================================================================== */

  /* Paper lantern, 7 x 9, with a painted heart and a tassel. Unlit it is lavender (see UNLIT). */
  const LANTERN = [
    "..KKK..",
    ".KYYYK.",
    "KYWYYOK",
    "KYmYmOK",
    "KYYmYOK",
    "KYYYYOK",
    ".KOOOK.",
    "..KKK..",
    "...R...",
  ];
  const UNLIT = { Y: "g", O: "D", m: "D", R: "D" };
  /* Wicker basket, 16 x 5, with a pink ribbon. Unlit lanterns peek out of it. */
  const BASKET = [
    "KKKKKKKKKKKKKKKK",
    "KYOYOYOpmYOYOYOK",
    "KOYOYOYpmOYOYOYK",
    "KYOYOYOpmYOYOYRK",
    ".KKKKKKKKKKKKKK.",
  ];
  /* Rose garden: a terracotta pot with dark soil, then a rose in three stages, all 9 wide on a stem with
     leaves (a, b = petal colours). Each is drawn with its last row on the
     pot's soil row. */
  const POT = [
    ".KKKKK.",
    "KPPPPPK", // soil
    "KYOOORK", // rim
    ".KOORK.",
    ".KORRK.",
    "..KKK..",
  ];
  /* the sprout in an empty pot: two outlined leaves, so it shows against the grass */
  const SPROUT = [
    ".KK.KK.",
    "KLGKGLK",
    ".KKGKK.",
    "..KGK..",
  ];
  const STEM = ["...KTK...", "KTTKTKTTK", "...KTK..."]; // an outlined stem with a leaf pair (it must show against the grass), rooted in the soil row
  const BUD = [
    "....K....",
    "...KaK...",
    "...KbK...",
    "....K....",
    ...STEM,
  ];
  const HALF = [
    "...KKK...",
    "..KaaaK..",
    "..KabaK..",
    "...KKK...",
    ...STEM,
  ];
  const ROSE = [
    "..KKKKK..",
    ".KaWaaaK.",
    ".KaaabaK.",
    ".KabaabK.",
    ".KaaabaK.",
    "..KbbbK..",
    "...KKK...",
    ...STEM,
  ];
  const ROSE_COLORS = [{ a: "p", b: "m" }, { a: "R", b: "m" }, { a: "W", b: "g" }, { a: "p", b: "m" }, { a: "Y", b: "O" }, { a: "W", b: "g" }, { a: "R", b: "m" }];

  /* A music box plays every sound these games make: a sine note with a bright overtone and a fast
     decay, through the engine's own pack-sound player (env.sfx.play), so the mute switch and the
     master volume apply. */
  const BOX = [587, 659, 740, 880, 988, 1175, 1319]; // D major, an octave up: the key of the Canon
  const plink = (sfx, freq, at = 0, vol = 0.16) =>
    sfx.play([
      { freq, dur: 0.55, type: "sine", vol, at },
      { freq: freq * 2.01, dur: 0.22, type: "triangle", vol: vol * 0.3, at },
    ]);
  const arpeggio = (sfx, notes, gap = 0.09) => notes.forEach((f, i) => plink(sfx, f, i * gap));

  /* ---- LOVE LANTERNS: tap the basket and a lantern lights and floats up, swaying, to hang in the
     sky. Each one that arrives warms the sky a step; the fifth lights all of it. ---- */
  const LANTERN_GOAL = 5;
  const SLOTS = [[0.5, 14], [0.2, 28], [0.7, 25], [0.35, 40], [0.65, 40], [0.1, 14], [0.9, 14], [0.5, 34], [0.28, 8], [0.72, 8]];
  const CAP = 10; // lanterns hanging at once; the oldest drifts away
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  function loveLanterns(env) {
    const { REDUCED, draw, dot, clamp, inBox, burst, sfx, hearts, say, unlock, hero, state } = env;
    const list = [];
    let made = 0, arrived = 0, done = false, cheerT = -1;
    const basket = () => ({ x: 6, y: env.FEET - 5 });
    const washes = new Map();

    // a calm warm wash over the sky: four flat bands that thicken toward the horizon, each one a
    // fixed ordered-dither tint (the Bayer matrix the sky itself uses), one cached canvas per step.
    // The top of the sky stays clear. Strength is a count of the 16 Bayer cells that get tinted.
    const BANDS = [0, 1, 2, 4];
    function wash(level) {
      const W = env.LW, H = env.SKY + env.GROUND;
      const key = `${level}:${W}:${H}`;
      let c = washes.get(key);
      if (c) return c;
      c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d");
      const top = Math.round(H * 0.3), bottom = H - 36;       // the band edges, in whole rows
      const rows = Math.ceil((bottom - top) / BANDS.length);
      for (let y = top; y < bottom; y++) {
        const strength = Math.round(BANDS[Math.min(BANDS.length - 1, Math.floor((y - top) / rows))] * level / LANTERN_GOAL);
        if (strength <= 0) continue;
        x.fillStyle = env.ground.material.id === "snow" ? env.P.D : env.P.Y;
        for (let px = 0; px < W; px++) if (BAYER[y & 3][px & 3] < strength) x.fillRect(px, y, 1, 1);
      }
      washes.clear(); // one size at a time
      washes.set(key, c);
      return c;
    }

    function target(l) {
      const s = SLOTS[l.slot];
      return { x: clamp(Math.round(s[0] * env.LW) - 3, 2, env.LW - 10), y: Math.max(4 - env.SKY, s[1] - Math.round(env.SKY * 0.4 * (l.slot % 3) / 2)) };
    }
    function pos(l) {
      const g = target(l);
      if (l.leaving) return { x: l.lx, y: l.ly - (l.t - l.tLeave) * 16 };
      const u = Math.min(1, l.t / l.dur), k = 1 - Math.pow(1 - u, 3);
      const sway = REDUCED ? 0 : Math.sin(l.t * 1.1 + l.ph) * (l.arrived ? 2.5 : 4 * (1 - k));
      const bob = REDUCED || !l.arrived ? 0 : Math.sin(l.t * 0.8 + l.ph) * 1.5;
      return { x: l.x0 + (g.x - l.x0) * k + sway, y: l.y0 + (g.y - l.y0) * k + bob };
    }

    function release() {
      const b = basket(), mx = b.x + 8, my = b.y - 4;
      const l = { slot: made % SLOTS.length, x0: mx - 3, y0: my - 6, t: 0, dur: REDUCED ? 0 : 4.2 + (made % 3) * 0.3, ph: made * 1.7, arrived: false, leaving: false };
      made++;
      list.push(l);
      const hanging = list.filter((o) => !o.leaving);
      if (hanging.length > CAP) { const o = hanging[0], p = pos(o); o.leaving = true; o.lx = p.x; o.ly = p.y; o.tLeave = o.t; }
      burst(mx, my - 2, 8, { colors: ["Y", "O", "W"], min: 8, max: 28, up: 25 });
      sfx.fizz();
      plink(sfx, BOX[(made - 1) % BOX.length]);
    }

    return {
      click(x, y) {
        const b = basket();
        if (!inBox(x, y, b.x - 2, b.y - 10, 20, 17)) return false;
        release();
        return true;
      },
      update(dt) {
        for (const l of list) {
          l.t += dt;
          if (!l.arrived && !l.leaving && l.t >= l.dur) {
            l.arrived = true;
            arrived++;
            plink(sfx, BOX[(arrived + 3) % BOX.length], 0, 0.09);
          }
        }
        for (let i = list.length - 1; i >= 0; i--) if (list[i].leaving && pos(list[i]).y < -env.SKY - 12) list.splice(i, 1);
        if (!done && arrived >= LANTERN_GOAL) {
          done = true;
          cheerT = 0.5;
          arpeggio(sfx, [BOX[0], BOX[2], BOX[4], BOX[6]], 0.12);
          sfx.twinkle();
          burst(env.LW / 2, 24 - env.SKY / 2, 26, { colors: ["Y", "O", "W", "p"], up: 5 });
          unlock("lanterns");
        }
        if (cheerT >= 0 && (cheerT -= dt) < 0) { hero.jump(); say("♥ ♥ ♥", 1.6); hearts(hero.headX, hero.y - 4, 5); }
      },
      drawBack(ctx) {
        const level = Math.min(LANTERN_GOAL, arrived);
        if (level > 0) ctx.drawImage(wash(level), 0, -env.SKY);
      },
      drawMid(ctx) {
        const b = basket();
        [[1, 6], [5, 8], [9, 6]].forEach(([dx, up]) => draw(ctx, LANTERN, b.x + dx, b.y - up, { swaps: UNLIT }));
        draw(ctx, BASKET, b.x, b.y);
        if (made === 0 && !REDUCED && Math.floor(state.t * 2) % 2) { dot(ctx, b.x + 4, b.y - 12, "Y"); dot(ctx, b.x + 11, b.y - 11, "W"); }
        if (made === 0 && REDUCED) { dot(ctx, b.x + 4, b.y - 12, "Y"); dot(ctx, b.x + 11, b.y - 11, "W"); }
      },
      drawFront(ctx) {
        const t = state.t;
        for (const l of list) {
          const p = pos(l), x = Math.round(p.x), y = Math.round(p.y);
          // a dithered halo: a diamond of every other pixel, shimmering by swapping which pixels
          const flip = REDUCED ? 0 : Math.floor(t * 2 + l.ph) & 1;
          for (let dy = -4; dy <= 12; dy++) for (let dx = -5; dx <= 11; dx++) {
            const r = Math.abs(dx - 3) * 0.9 + Math.abs(dy - 4) * 0.75;
            if (r < 8 && ((dx + dy + flip) & 1) === 0) dot(ctx, x + dx, y + dy, r < 5 ? "Y" : "O");
          }
          draw(ctx, LANTERN, x, y);
        }
      },
      next() {
        return arrived + list.filter((l) => !l.arrived && !l.leaving).length < LANTERN_GOAL
          ? [basket().x + 8, basket().y - 1]
          : null;
      },
    };
  }

  /* ---- ROSE GARDEN: seven pots stand in the shape of a heart. Tap one and a rose grows;
     bloom them all and a vine draws the heart round them. ---- */
  const HEART_PLOTS = [[-9, 0], [9, 0], [-15, 6], [15, 6], [-8, 11], [8, 11], [0, 15]]; // the pots, from the garden's centre
  const VINE = [0, 2, 4, 6, 5, 3, 1]; // the order the outline visits them

  function roseGarden(env) {
    const { REDUCED, draw, dot, inBox, burst, sfx, hearts, say, unlock, hero, state } = env;
    const CX = 44, TOP = env.FEET - 5; // garden centre, and the row of the top seeds
    // Glazed pots on the coast, ice-blue planters under the moon.
    const pots = {
      sand: { swaps: { Y: "C", O: "S", R: "T" } },
      snow: { swaps: { Y: "W", O: "C", R: "B" } },
    };
    const pot = pots[env.ground.material.id];
    const plots = HEART_PLOTS.map(([dx, dy], i) => ({ x: CX + dx, y: TOP + dy, sw: ROSE_COLORS[i], t: -1 }));
    let blooms = 0, done = false, doneT = 0, cheered = false;

    // the outline: straight runs between the blooms, with the dip between the lobes
    const path = [];
    {
      const pts = VINE.map((i) => [plots[i].x, plots[i].y - 6]);
      pts.push([CX, TOP - 4]);
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let k = 0; k < n; k++) path.push([Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n)]);
      }
    }

    function bloom(p) {
      p.t = REDUCED ? 1 : 0;
      blooms++;
      plink(sfx, BOX[(blooms - 1) % BOX.length]);
      burst(p.x, p.y - 6, 6, { colors: ["p", "m", "W"], min: 8, max: 24, up: 18 });
      if (blooms === plots.length) {
        done = true;
        arpeggio(sfx, [BOX[0], BOX[2], BOX[4], BOX[5], BOX[6]], 0.1);
        hearts(CX, TOP - 8, 6);
        hero.walkTo(CX + 14);
        unlock("roses");
      }
    }

    return {
      click(x, y) {
        // After the heart blooms the ground belongs to the pet game again.
        if (done) return false;
        // the nearest pot under the tap; an empty pot wins over a bloom beside it
        const hit = plots.filter((q) => inBox(x, y, q.x - 5, q.y - 11, 11, 14));
        const dist = (q) => Math.hypot(x - q.x, y - (q.y - 3)) + (q.t < 0 ? 0 : 6);
        const p = hit.sort((a, b) => dist(a) - dist(b))[0];
        if (!p) return false;
        if (p.t < 0) bloom(p);
        else { plink(sfx, BOX[(p.x + p.y) % BOX.length], 0, 0.09); hearts(p.x, p.y - 8, 1); }
        return true;
      },
      update(dt) {
        for (const p of plots) if (p.t >= 0) p.t += dt;
        if (done) {
          doneT += dt;
          if (!cheered && doneT > 1.4) { cheered = true; hero.jump(); say("♥", 1.6); hearts(CX, TOP - 12, 4); }
          if (!REDUCED && Math.floor(doneT / 2.2) !== Math.floor((doneT - dt) / 2.2)) hearts(CX, TOP - 10, 1);
        }
      },
      drawMid(ctx) {
        if (done) {
          const head = REDUCED ? -1 : Math.floor(doneT * 24) % path.length;
          path.forEach(([x, y], i) => {
            const d = head < 0 ? 99 : (head - i + path.length) % path.length;
            dot(ctx, x, y, d === 0 ? "W" : d < 3 ? "Y" : i % 2 ? "m" : "p");
          });
        }
        plots.forEach((p, i) => {
          draw(ctx, POT, p.x - 3, p.y - 4, pot);
          if (p.t < 0) {
            // a green sprout in the soil that bobs, and a twinkle over the pot that says "tap me"
            const a = REDUCED ? 0 : Math.floor(state.t * 1.6 + i) & 1;
            draw(ctx, SPROUT, p.x - 3, p.y - 7 - a);
            const tw = REDUCED ? 0.1 : ((state.t + i * 0.37) % 2.4);
            if (tw < 0.5) {
              const sx = p.x + 4, sy = p.y - 9;
              dot(ctx, sx, sy, tw < 0.25 ? "Y" : "W");
              if (tw >= 0.12 && tw < 0.38) { dot(ctx, sx - 1, sy, "Y"); dot(ctx, sx + 1, sy, "Y"); dot(ctx, sx, sy - 1, "Y"); dot(ctx, sx, sy + 1, "Y"); }
            }
            return;
          }
          const f = p.t < 0.14 ? BUD : p.t < 0.28 ? HALF : ROSE;
          draw(ctx, f, p.x - 4, p.y - 2 - f.length, { swaps: p.sw });
        });
      },
      next() {
        const p = plots.find((q) => q.t < 0);
        return p ? [p.x, p.y - 3] : null;
      },
    };
  }

  const up = (s) => s.toUpperCase();

  HB.packs.occasions.anniversary = {
    id: "anniversary",
    // the page around the card: soft gingham behind the canvas (style.css)
    page: { bg: "#e9dbf0", check: "rgba(255, 250, 242, 0.30)" },
    // a second animal of the character's species walks in after the title screen (see birthday.js, "COMBO DATA")
    partner: true,
    /* hushed: the party slows to half pace (fewer balloons, sparse sparkles) and the moments are about
       the two animals together. Read as env.intent by the packs. */
    intent: { tone: "hushed", pace: 0.5 },
    /* The goals, in the order of the goals sheet. "trick" is the character's signature goal.
       lanterns and roses are this occasion's own games (below). The engine unlocks pop, fw and the
       rest by id; a built-in this list leaves out still plays its trigger and unlocks nothing. Seven goals.
       Games get a tap in this order, and the cat's and the bunny's tricks take any tap on the grass, so
       "roses" (whose lower pots stand on the grass) must come before "trick". */
    goals: ["wish", "pet", "gifts", "lanterns", "roses", "trick", "topgun"],
    games: {
      lanterns: {
        goal: () => ({ name: "LOVE LANTERNS", desc: `Light ${LANTERN_GOAL} paper lanterns from the basket and send them up` }),
        create: loveLanterns,
      },
      roses: {
        goal: () => ({ name: "ROSE GARDEN", desc: `Bloom all ${HEART_PLOTS.length} roses to draw a heart` }),
        create: roseGarden,
      },
    },
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, cake: CAKE, plate: PLATE, flyer: BIPLANE, table: HB.buildTable("D"), lantern: LANTERN, basket: BASKET, pot: POT, sprout: SPROUT, bud: BUD, half: HALF, rose: ROSE },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "hat" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from (the cake's top-left). `candles` returns the slots for
       the years together: 1-7 stick candles, 8 or more one number candle per
       digit, none given 5. They stand on the two ledges of the bottom tier,
       one on each side of the top tier, so the heart topper, both tiers and
       the flames never overlap. */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x + 1, y: table.y - 2 };
        const cake = { x: plate.x + 1, y: plate.y - (CAKE_H - 1) };
        return { anchor: cake, parts: [{ sprite: PLATE, ...plate }, { sprite: CAKE, ...cake }] };
      },
      hit: { x: -1, y: 0, w: 34, h: 27 },
      candles(years, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        const FRONT = cy + LEDGE + 1 - 5, BACK = FRONT - 1; // candle tops; a back-row candle stands on the ledge's far row
        if (years && years >= 8) {
          // number candles, one per digit, one on each ledge (a third, for 100+ years, stands in front)
          const digits = String(years).slice(0, 3).split("");
          const xs = digits.length === 1 ? [0] : digits.length === 2 ? [0, 24] : [0, 12, 24];
          digits.forEach((d, i) => out.push({ kind: "digit", ch: d, x: cx + xs[i], y: cy + 8, w: 6, color: i % 2 ? "D" : "m", lit: true }));
        } else {
          const n = years || 5;
          const stripes = ["m", "Y", "p", "D", "R", "L", "S"];
          // flanking the top tier: half the candles on each ledge, one row at pitch 3, or a zig-zag of two rows when four share a side
          const ROW = { 0: [], 1: [[4, FRONT]], 2: [[3, FRONT], [6, FRONT]], 3: [[1, FRONT], [4, FRONT], [7, FRONT]], 4: [[1, FRONT], [3, BACK], [5, FRONT], [7, BACK]] };
          const left = ROW[Math.ceil(n / 2)];
          const right = ROW[Math.floor(n / 2)].map(([x, y]) => [30 - x, y]).reverse(); // mirrored: a 2-wide candle at x sits at 30 - x
          [...left, ...right].forEach(([x, y], i) => out.push({ kind: "stick", x: cx + x, y, w: 2, color: stripes[i % stripes.length], lit: true }));
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "P", b: "D", c: "g", r: "p", s: "m" }, x: (table) => table.x - 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "O", b: "Y", c: "W", r: "m", s: "R" }, x: (table) => table.x - 26,
        hat: { sprite: CROWN, anchor: "crown" },
        text: () => "A FLOWER CROWN?", color: "p", worn: (c) => `PRETTY ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "m", b: "p", c: "W", r: "Y", s: "R" }, x: (table, width) => width - 14,
        text: () => "SURPRISE!", color: "p" },
    ],

    // The wrapped present on the lock screen: box [base, light, shade], its polka dots, ribbon [base, light, shade].
    lockGift: { box: ["D", "g", "P"], dots: "W", ribbon: ["R", "p", "m"] },

    /* A biplane tows the banner. `tow.y` is where the rope leaves the sprite and
       `tow.bannerY` where the banner's top sits, both from the sprite's top.
       `nozzle.y` is the row the exhaust puffs leave from. */
    flyer: {
      sprite: BIPLANE, w: 40, h: 15,
      tow: { y: 8, bannerY: 3, rope: "D" },
      nozzle: { y: 8 },
      trail: ["W", "p", "g", "C", "p"],
      flame: ["W", "g", "g", "C", "S"],
      banner: { edge: "K", fill: "W", trim: "p", ink: "m" },
      // the pass: a low prop drone that swells and fades, and one sliding note (see sfx.flyer)
      sound: {
        noise: { from: 1400, to: 450, q: 0.9, peak: 0.25 },
        tone: { freq: 230, type: "sawtooth", vol: 0.03, slide: -90 },
      },
    },

    /* The ground-bass tune of Pachelbel's Canon in D (c. 1680, public domain), at
       half-note pace: the walk down and up, then down again, and a slow close. */
    song: {
      beat: 0.35,
      notes: { D4: 294, E4: 330, Fs4: 370, G4: 392, A4: 440, B4: 494, Cs5: 554, D5: 587, E5: 659, Fs5: 740 },
      melody: [
        ["Fs5", 2], ["E5", 2], ["D5", 2], ["Cs5", 2], ["B4", 2], ["A4", 2], ["B4", 2], ["Cs5", 2],
        ["D5", 2], ["Cs5", 2], ["B4", 2], ["A4", 2], ["G4", 2], ["Fs4", 2], ["G4", 2], ["E4", 2],
        ["Fs4", 2], ["E4", 2], ["D4", 4],
      ],
    },

    copy: {
      // in the party
      celebrate: "HAPPY ANNIVERSARY!",
      relit: "RELIGHT THE SPARK!",
      allOut: "ALL OUT! RELIGHT?",
      centerpiecePokes: ["NOT YET!", "AFTER THE WISH", "SO SWEET"],
      barrelRoll: "LOVE LOOP!",
      flyerText: (name) => (name ? `HAPPY ANNIVERSARY ${name}!` : "HAPPY ANNIVERSARY!"),
      snapshotFile: "happy-anniversary",
      // `name` is null when the recipient has none (or the font cannot draw it)
      wishes: (c, name) =>
        [
          "YAY!", "FOREVER ♥", "MY FAVORITE", "MORE CAKE!", c.voice.cheer,
          "STILL YOU", "HUGS!", "SO LOVED", "CHEERS!", "WISH BIG", "TO US!",
          "ALWAYS ♥", "♥ ♥ ♥", "XOXO",
        ].concat(name ? [`HI ${name}!`, `${name} ♥`] : []),
      // `n` holds the thresholds the engine counts to, so copy and rule cannot drift
      goals: (c, n, ballName) => ({
        wish:   { name: "MAKE A WISH", desc: "Blow out every candle on the cake" },
        pop:    { name: "POP STAR",    desc: `Pop ${n.pop} balloons` },
        pet:    { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts:  { name: "UNWRAPPED",   desc: "Open every present" },
        fw:     { name: "SKY PAINTER", desc: `Launch ${n.fw} sky sparkles` },
        fetch:  { name: "FETCH!",      desc: `Throw the ${ballName} for the ${c.noun} ${n.fetch} times` },
        topgun: { name: "LOVE LOOP",   desc: "Make the biplane do a loop-de-loop" },
      }),

      // around the party
      startTitle: ["Happy", "Anniversary!"],   // one entry per line of the title screen
      // `c` is the character pack, `s` the scenery pack
      stageLabel: (c, s) =>
        `Pixel-art anniversary party: ${c.look} in a tiny top hat, a tall wedding cake with a heart on top, a basket of paper lanterns, a rose garden, presents, balloons and ${s.label}. ` +
        `A biplane flies by towing an anniversary banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      flyerButton: "Biplane flyby",
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special anniversary reward!",
      title: (name) => (name ? `Happy Anniversary, ${name}!` : "Happy Anniversary!"),
      subtitle: (years) => (years ? `${years} ${years === 1 ? "year" : "years"} together, and counting!` : "a little pixel party, made with love"),
      collageTitle: (name) => (name ? `Happy Anniversary, ${name} ♥` : "Happy Anniversary ♥"),
      cardMessage: (c) =>
        "Here's to another year of laughing together, cozy nights in and all the adventures still to come. " +
        `Thank you for being my favorite person (the ${c.noun} agrees).`,
      cardFrom: (c) => `with love & ${c.sendoff}`,
      // `ground` is what the scenery's floor is made of; `sceneryHint` is its own tip, or undefined
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the balloons to pop them",
        "Tap the lantern basket to light a lantern and warm the sky",
        "Light five lanterns and the whole sky glows",
        "Tap the flower pots to grow roses",
        "Bloom all seven roses to draw a heart",
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} ${c.moveVerb}`,
        c.trickHint(ground),
        "Open the presents!",
        "Blow out the candles and make a wish!",
        "Tap the sky for sparkle bursts",
        "Tap the biplane for a loop-de-loop!",
        ...(coarse
          ? ["Tap high in the sky for sparkles"]
          : [`Arrow keys walk the ${c.noun}, space jumps, J calls the biplane`]),
        `The ${c.noun} naps if you go quiet...`,
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],

      // the lock screen
      lock: {
        bubbles: (shortDate) => ({
          wait: ["NOT YET!", `OPENS ${shortDate}!`, "NO PEEKING!", "PATIENCE, LOVE", "SOON!"],
          day: ["JUST FOR YOU ♥", "USE THE KEY!", "ONLY FOR YOU ♥", "WHO GOES THERE?", "KEY PLEASE!"],
        }),
        msgs: (dateLabel) => ({
          wait: `THIS PRESENT UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: [
            "THIS PRESENT IS FOR ONE <b>VERY SPECIAL PERSON</b> ONLY. IF THAT'S YOU, USE THE <b>KEY BOX</b> →",
            "SORRY, <b>SWEETHEARTS ONLY</b>! THE CHAINS WON'T BUDGE WITHOUT THE KEY →",
            "ONLY MY <b>FAVORITE PERSON</b> KNOWS THE PASSWORD. TRY THE <b>KEY BOX</b> →",
            "NO KEY, NO CAKE! <b>USE THE KEY BOX</b> TO OPEN YOUR PRESENT →",
          ],
        }),
        bigDay: "IT'S OUR DAY!",
        dayCount: "★ SWEETHEARTS ONLY ★",
        welcome: "WELCOME, SWEETHEART!",
        unwrapping: "<b>HAPPY ANNIVERSARY!</b> UNWRAPPING...",
      },
    },
  };
})(window.HB);
