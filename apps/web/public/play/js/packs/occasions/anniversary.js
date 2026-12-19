/* ==========================================================================
   OCCASION PACK: anniversary
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The mechanics (presents, candles, the flyby) live
   in the engine; this pack dresses them and owns two mini games of its own:
   LOVE LANTERNS (a basket of paper lanterns that warm the sky) and TWO STRAWS
   (a milkshake for the pair to share). See birthday.js for the Game shape.
   Copy that names the character takes it as `c` (see the character pack).
   Here the age is the number of years together.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* Gold tiara with a faceted heart. Shares the flower crown's eight-pixel band. */
  const HAT = [
    "..K..K..",
    ".KpKKpK.",
    "KKWppmKK",
    "KYKmmKYK",
    ".KOYYOK.",
    "..KKKK..",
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

  /* Three tiers of ivory fondant with a heart, gold trim and piped
     garlands. The lower tier has two broad candle ledges. */
  const CAKE_W = 36, CAKE_H = 34, LEDGE = 22;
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
    tier(12, 7, 10, [
      "WWWWWWWWWW",
      "gWgWgWgWgW",
      "WWWWWWWWWW",
      "pppppppppp",
      "mmmmmmmmmm",
    ], 1);
    tier(10, 13, 14, [
      "W".repeat(14),
      "gW".repeat(7),
      "WWWWppWWppWWWW",
      "WWWWpmmmmpWWWW",
      "WWWWppWWppWWWW",
      "W".repeat(14),
      "Y".repeat(14),
    ], 1);
    tier(0, LEDGE - 1, CAKE_W - 2, [
      "W".repeat(34),
      "W".repeat(34),
      "gW".repeat(17),
      "W" + "pWWWWWWp".repeat(4) + "W",
      "W" + "mpWWWWpm".repeat(4) + "W",
      "W" + "WmppppmW".repeat(4) + "W",
      "W" + "WWmmmmWW".repeat(4) + "W",
      "W".repeat(34),
      "Y".repeat(34),
      "O".repeat(34),
      "Wg".repeat(17),
    ], 2);
    HEART_TOPPER.forEach((row, r) => row.split("").forEach((ch, c) => { grid[r][13 + c] = ch; }));
    return grid.map((r) => r.join(""));
  }
  const CAKE = buildCake();
  // a doily-edged plate, 38 wide, a little wider than the bottom tier
  const PLATE = ["K" + "W".repeat(36) + "K", ".K" + "gW".repeat(17) + "K."];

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

  // Ribbed silk around a warm core, with a hanging loop, brass caps and tassel.
  const LANTERN = [
    ".....KKK.....",
    "....K...K....",
    "...KKKKKKK...",
    "...KYYYOOK...",
    "..KRRRRRRRK..",
    ".KROOYYYOORK.",
    "KROYYWWWYYORK",
    "KRRROOOOORRRK",
    "KROYYWWWYYORK",
    "KROYYWWWYYORK",
    "KRRROOOOORRRK",
    ".KROOYYYOORK.",
    "..KRRRRRRRK..",
    "...KYYYOOK...",
    "...KKKKKKK...",
    "......Y......",
    ".....RmR.....",
    ".....R.R.....",
  ];
  const BASKET = [
    "KKKKKKKKKKKKKKK",
    "KYYYYYYYYYYYYOK",
    ".KOOROOROORORK.",
    ".KROOROOROORRK.",
    "..KKKKKKKKKKK..",
  ];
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
  // Five staggered lights leave the moon, sun and edges of the sky clear.
  const SLOTS = [[0.46, 4], [0.32, 10], [0.60, 10], [0.18, 17], [0.74, 17]];
  const LANTERN_GOAL = SLOTS.length;
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  function loveLanterns(env) {
    const { REDUCED, draw, dot, clamp, inBox, burst, sfx, hearts, say, unlock, hero, state } = env;
    const list = [];
    let made = 0, arrived = 0, done = false, cheerT = -1;
    const basket = () => ({ x: 4, y: env.FEET - 5 });
    const washes = new Map();
    const sky = env.ground.material.id === "sand" ? beachSky(env) : null; // the beach's own sky life (below)

    // a calm warm wash over the sky: four flat bands that thicken toward the horizon, each one a
    // fixed ordered-dither tint (the Bayer matrix the sky itself uses), one cached canvas per step.
    // The top of the sky stays clear. Strength is a count of the 16 Bayer cells that get tinted.
    const BANDS = [0, 0, 1, 2];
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
      return { x: clamp(Math.round(s[0] * env.LW) - 6, 2, env.LW - 15), y: s[1] - Math.round(env.SKY * 0.4) };
    }
    function pos(l) {
      const g = target(l);
      const u = REDUCED ? 1 : Math.min(1, l.t / l.dur), k = 1 - Math.pow(1 - u, 3);
      const sway = REDUCED ? 0 : Math.sin(l.t * 1.1 + l.ph) * (l.arrived ? 2.5 : 4 * (1 - k));
      const bob = REDUCED || !l.arrived ? 0 : Math.sin(l.t * 0.8 + l.ph) * 1.5;
      return { x: l.x0 + (g.x - l.x0) * k + sway, y: l.y0 + (g.y - l.y0) * k + bob };
    }

    function release() {
      const b = basket(), mx = b.x + 7, my = b.y - 4;
      const l = { slot: made, x0: mx - 6, y0: my - 11, t: 0, dur: REDUCED ? 0 : 4.2 + (made % 3) * 0.3, ph: made * 1.7, arrived: false };
      made++;
      list.push(l);
      burst(mx, my - 2, 8, { colors: ["Y", "O", "W"], min: 8, max: 28, up: 25 });
      sfx.fizz();
      plink(sfx, BOX[(made - 1) % BOX.length]);
    }

    return {
      click(x, y) {
        const b = basket();
        if (made >= LANTERN_GOAL || !inBox(x, y, b.x - 1, b.y - 15, 17, 20)) return false;
        release();
        return true;
      },
      update(dt) {
        if (sky) sky.update(dt);
        for (const l of list) {
          l.t += dt;
          if (!l.arrived && l.t >= l.dur) {
            l.arrived = true;
            arrived++;
            plink(sfx, BOX[(arrived + 3) % BOX.length], 0, 0.09);
          }
        }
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
        if (sky) sky.drawBack(ctx);
        const level = Math.min(LANTERN_GOAL, arrived);
        if (level > 0) ctx.drawImage(wash(level), 0, -env.SKY);
        // Released lanterns pass behind the biplane and its message.
        for (const l of list) {
          const p = pos(l);
          draw(ctx, LANTERN, p.x, p.y);
        }
      },
      drawMid(ctx) {
        const b = basket();
        if (made < LANTERN_GOAL) {
          draw(ctx, LANTERN, b.x + 1, b.y - 15);
          if (REDUCED || Math.floor(state.t * 2) % 2) {
            dot(ctx, b.x, b.y - 13, "Y");
            dot(ctx, b.x + 14, b.y - 11, "W");
          }
        }
        draw(ctx, BASKET, b.x, b.y);
      },
      next() {
        return made < LANTERN_GOAL ? [basket().x + 7, basket().y - 7] : null;
      },
    };
  }

  /* ---- TWO STRAWS: a tall soda-fountain glass of pink shake, a bendy straw leaning out to each side.
     Tap it and the pair walk up to their straws; each tap is one sip and they lean in a little closer.
     The fifth empties the glass: the two noses meet over it, a heart pops and the pair go back to
     wandering. ---- */
  const SIPS = 5;
  const HEART = [
    ".KKK.KKK.",
    "KpWpKpppK",
    "KpWppppmK",
    "KpppppmmK",
    ".KpppmmK.",
    "..KpmmK..",
    "...KmK...",
    "....K....",
  ];
  const HEART_SMALL = [".K.K.", "KpWpK", ".KpK.", "..K.."];
  const CHERRY = ["..KK.", ".KRRK", "KRWRK"];
  // The glass, 15 wide and 18 tall: whipped cream, the rim, an eight-row tulip bowl, a stem and a foot.
  // BOWL is [first inside column, inside width] for each bowl row; FILLED the bowl rows holding shake after 0..5 sips.
  const BOWL = [[1, 13], [1, 13], [2, 11], [2, 11], [3, 9], [3, 9], [4, 7], [5, 5]];
  const FILLED = [8, 6, 5, 3, 1, 0];
  const GLASS_W = 15, GLASS_H = 18, GLASS_C = 7; // size, and the middle column
  function buildGlass(sips) {
    const g = Array.from({ length: GLASS_H }, () => Array(GLASS_W).fill("."));
    const put = (y, x, s) => [...s].forEach((c, i) => { if (c !== ".") g[y][x + i] = c; });
    put(0, 5, "KKKKK");
    put(1, 3, "KWWWWWWWK");
    put(2, 2, "KWgWWWWWgWK");
    put(3, 1, "KWWWWWWWWWWWK");
    put(4, 0, "KCCCCCCCCCCCCCK");
    const top = BOWL.length - FILLED[sips]; // the first bowl row that holds shake
    BOWL.forEach(([x0, w], i) => {
      g[5 + i][x0 - 1] = "K";
      g[5 + i][x0 + w] = "K";
      for (let k = 0; k < w; k++) {
        let c = ".";
        if (i === top) c = k % 3 === 0 ? "W" : "p";
        else if (i > top) c = i >= BOWL.length - 3 || k === w - 1 || (k * 5 + i * 3) % 11 === 0 ? "m" : "p";
        if (k === 0 && i <= 4) c = "W"; // the shine down the glass's left side
        g[5 + i][x0 + k] = c;
      }
    });
    put(13, 5, "KKKKK");
    put(14, 6, "KCK");
    put(15, 6, "KCK");
    put(16, 3, "KCCCCCCCK");
    put(17, 3, "KKKKKKKKK");
    return g.map((r) => r.join(""));
  }
  const GLASSES = Array.from({ length: SIPS + 1 }, (_, n) => buildGlass(n));

  /* A bendy straw: a stub up out of the shake beside the cherry, then an arm from the elbow out and down to
     wherever the mouth is (at rest, 45 degrees to a tip level with the faces). A straight run of pixels in
     red and cream stripes with a dark edge. */
  const STUB = 4, ARM = 7, ELBOW = -1;  // the stub's distance from the glass's middle, the resting arm's length, the elbow's row
  const line = (x0, y0, x1, y1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), out = [];
    for (let i = 0; i <= n; i++) out.push([Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1))]);
    return out;
  };

  function twoStraws(env) {
    const { REDUCED, draw, dot, inBox, sfx, hearts, unlock, state, FEET, hero } = env;
    const character = HB.pack.character, W = hero.width;
    const A = character.anchors;
    const NOSE = 21;                                    // a right-facing character's nose: its last pixel from the left edge (the same in all three packs)
    const mouthY = FEET - character.height + character.face.mouth.y;
    const REACH = 10, LEAN = 0.8;                       // nose to the glass's middle at the first sip, and how far each sip leans in
    // The glass's middle: in the clear middle of the card, a little left of centre. The hero rests just to its
    // left, and every combo's moment plays around the centre (the meadow pups' daisy patch starts 16 px left
    // of it), so the glass's tap box ends where that one begins.
    const cx = () => Math.round(env.LW / 2) - 20;
    const gx = () => cx() - GLASS_C, gy = () => FEET - GLASS_H;
    const partner = () => (env.partner && env.partner.present ? env.partner : null);
    // Where each stands for sip k; k = SIPS is the kiss, noses touching over the glass.
    const seats = (k) => {
      const off = REACH - LEAN * k, kiss = k >= SIPS;
      const list = [{ a: hero, face: 1, x: cx() - (kiss ? 1 : off) - NOSE }];
      const p = partner();
      if (p) list.push({ a: p, face: -1, x: cx() + (kiss ? 1 : off) - (W - 1 - NOSE) });
      return list;
    };
    let sips = 0, want = 0, phase = "idle", t = 0, slurped = false, sipped = false, begun = false, hopT = -1, popT = -1;

    const slurp = () => sfx.play([
      { noise: true, freq: 2600, dur: 0.1, vol: 0.09, q: 1.6 },
      { noise: true, freq: 1500, dur: 0.12, vol: 0.08, q: 2, at: 0.09 },
      { noise: true, freq: 900, dur: 0.14, vol: 0.07, q: 2.4, at: 0.19 },
      { freq: 420, dur: 0.12, type: "sine", vol: 0.05, slide: 260, at: 0.3 },
    ]);
    // Walk everyone to their seat for sip k and turn them in; true once all are there.
    // Walking stops 1.5 px short of its target, so the target leads the seat by 1.3.
    function gather(k) {
      let there = true;
      for (const { a, face, x } of seats(k)) {
        a.busy(3);
        const dx = x - a.x;
        if (a.state !== "idle" || Math.abs(dx) > 2.2) {
          there = false;
          if (Math.abs(dx) > 2.2) a.walkTo(x + Math.sign(dx) * 1.3, Math.abs(dx) > 14);
        }
        a.face(face);
      }
      return there;
    }
    function release() {
      hero.busy(0);
      const p = partner();
      if (p) p.busy(0);
    }

    // One straw as pixels, side -1 (left) or 1: up from the shake, then the arm from the elbow to the mouth of whoever
    // is drinking from it, or at rest to a tip beside the glass.
    function strawPixels(side) {
      const x0 = cx() + side * STUB, y0 = gy() + ELBOW, a = side < 0 ? hero : partner();
      let tx = x0 + side * ARM, ty = y0 + ARM;
      if (a && phase !== "kiss" && phase !== "pop" && sips < SIPS) {
        const mx = Math.round(a.x + (side < 0 ? A.mouth.right + 1 : A.mouth.left - 1));
        if (Math.abs(mx - cx()) <= 24 && Math.abs(mx - cx()) > STUB + 1) { tx = mx; ty = mouthY; }
      }
      const out = [];
      for (let y = gy() + 10; y > y0; y--) out.push({ x: x0, y, arm: false });
      for (const [x, y] of line(x0, y0, tx, ty)) out.push({ x, y, arm: true });
      return out;
    }
    function drawStraw(ctx, side, tipOnly) {
      const all = strawPixels(side), last = all.length - 1, px = tipOnly ? all.slice(-7) : all;
      const steep = (p, i) => (i === 0 || i === all.length - 1 ? true : Math.abs(all[i + 1].x - all[i - 1].x) <= Math.abs(all[i + 1].y - all[i - 1].y));
      for (const p of px) {
        if (!p.arm && p.y >= gy()) continue; // inside the glass: no edge
        if (steep(p, all.indexOf(p))) { dot(ctx, p.x - 1, p.y, "K"); dot(ctx, p.x + 1, p.y, "K"); }
        else { dot(ctx, p.x, p.y - 1, "K"); dot(ctx, p.x, p.y + 1, "K"); }
      }
      const e = all[last];
      dot(ctx, e.x, e.y + 1, "K"); dot(ctx, e.x + side, e.y, "K");
      for (const p of px) dot(ctx, p.x, p.y, ((last - all.indexOf(p)) >> 1) & 1 ? "W" : "R");
    }
    // the shake rising up a straw: a short slug of pink from the glass to the mouth
    function drawSlug(ctx, side, u) {
      const px = strawPixels(side), head = Math.round(u * (px.length + 3));
      for (let d = 0; d < 4; d++) { const p = px[head - d]; if (p) dot(ctx, p.x, p.y, d === 3 ? "m" : "p"); }
    }

    return {
      click(x, y) {
        if (phase === "done" || sips + want >= SIPS || !inBox(x, y, gx(), gy() + 5, GLASS_W - 3, 6)) return false; // the bowl: the one band of rows and columns no combo's moment taps use
        const p = partner();
        if (hero.state === "sleep" || (p && p.state === "sleep")) return false; // a tap wakes nobody here: let the engine pet them awake
        begun = true;
        want++;
        return true;
      },
      update(dt) {
        if (popT >= 0) {
          popT += dt;
          hero.busy(3);
          const p = partner();
          if (p) p.busy(3);
          if (popT > 2.2) { popT = -1; phase = "done"; release(); }
        }
        if (phase === "idle" && want > 0 && gather(sips)) { phase = "sip"; t = 0; slurped = false; want--; }
        else if (phase === "sip") {
          t += dt;
          gather(sips + 1); // the lean: one step closer to the straw
          if (!slurped && t > 0.15) { slurped = true; slurp(); }
          if (t > 0.7 && !sipped) { sipped = true; sips++; }
          if (t > 0.95) {
            sipped = false;
            if (sips >= SIPS) { phase = "kiss"; t = 0; }
            else { phase = "idle"; hero.busy(2.5); if (partner()) partner().busy(2.5); }
          }
        } else if (phase === "kiss") {
          if (hopT < 0) {
            if (gather(SIPS)) { t += dt; if (t > 0.3) { hopT = 0; hero.jump(); if (partner()) partner().jump(); } }
          } else {
            hopT += dt;
            hero.busy(3);
            if (partner()) partner().busy(3);
            if (hopT > 0.27) {
              phase = "pop"; popT = 0;
              hearts(cx(), mouthY - 6, 5);
              arpeggio(sfx, [BOX[2], BOX[4], BOX[5], BOX[6]], 0.1);
              unlock("shake");
            }
          }
        }
      },
      drawMid(ctx) {
        const x = gx(), y = gy();
        draw(ctx, GLASSES[sips], x, y);
        draw(ctx, CHERRY, x + 5, y - 2 - (REDUCED || begun ? 0 : Math.floor(state.t * 1.6) & 1)); // the cherry bobs: tap me
        drawStraw(ctx, -1, false);
        drawStraw(ctx, 1, false);
        const tw = REDUCED ? 0.1 : state.t % 2.4;
        if (!begun && tw < 0.5) {
          const sx = x + GLASS_W + 4, sy = y - 4;
          dot(ctx, sx, sy, tw < 0.25 ? "Y" : "W");
          if (tw >= 0.12 && tw < 0.38) { dot(ctx, sx - 1, sy, "Y"); dot(ctx, sx + 1, sy, "Y"); dot(ctx, sx, sy - 1, "Y"); dot(ctx, sx, sy + 1, "Y"); }
        }
      },
      drawFront(ctx) {
        // the straw ends stay in front of the faces, so the straws go into the mouths
        if (phase === "idle" || phase === "sip") {
          for (const side of [-1, 1]) {
            drawStraw(ctx, side, true);
            if (phase === "sip" && t > 0.15 && t < 0.7) drawSlug(ctx, side, (t - 0.15) / 0.55);
          }
        }
        if (popT >= 0) {
          const g = popT > 0.12 ? HEART : HEART_SMALL;
          draw(ctx, g, cx() - (g[0].length >> 1), FEET - character.height - 3 - g.length - (REDUCED ? 0 : Math.min(4, popT * 12)));
        }
      },
      // One tap per sip, and only once the last one is drunk: the pair walk over the glass on their way
      // to it, and a tap that lands on a face pats it (a hop) instead of ordering the next sip.
      next() { return phase === "idle" && want === 0 ? [cx(), gy() + 8] : null; },
    };
  }

  /* ---- THE BEACH SKY: the sunset sky above the beach is a wide dark band with a few stars. Anniversary
     fills it in with a calm, loved-up mood of its own: twinkling stars near the top, drifting pink and
     gold cloud bands, two gulls flying as a pair and a gold heart kite tied to the right palm. It draws
     behind everything, well clear of the sun and over the strip the biplane and the lanterns use, and
     it is keyed on the scenery's sand: the meadow and the snow have their own skies. ---- */
  const GULL_PAIR = [["W...W", ".W.W.", "..W.."], ["..W..", ".WWW.", "W...W"]];
  const KITE_TAIL = ["p", "W", "Y", "p", "W", "Y"];

  function beachSky(env) {
    const { REDUCED, draw, dot } = env;
    const rnd = env.seeded(1407);
    // a fixed pool of stars, shown by how much sky there is: [across 0-1, down 0-1, twinkle phase]
    const stars = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd() * 6]);
    // pink and gold cloud bands: [start across, row 0-1 of the sky above the sunset, length, drift per second]
    const bands = [[0.12, 0.2, 30, 1.6], [0.62, 0.45, 38, 1.1], [0.38, 0.72, 26, 1.9], [0.86, 0.1, 22, 1.3], [0.05, 0.9, 34, 0.9]];
    let clock = 0;
    const top = () => -env.SKY + 2, span = () => env.SKY + 18; // the dark upper band: from the first row to the sunset

    return {
      update(dt) { if (!REDUCED) clock += dt; },
      drawBack(ctx) {
        const LW = env.LW, SKY = env.SKY;
        // stars: a few on a desktop card, a field on a phone's tall sky
        const n = Math.min(stars.length, Math.round((LW * span()) / 420));
        for (let i = 0; i < n; i++) {
          const [u, v, ph] = stars[i], x = Math.round(u * (LW - 2)) + 1, y = Math.round(top() + v * span());
          const beat = REDUCED ? 0 : (clock * 0.8 + ph) % 6;
          dot(ctx, x, y, i % 5 === 0 ? "Y" : i % 3 === 0 ? "C" : "W");
          if (beat < 0.5 && i % 2 === 0) { dot(ctx, x - 1, y, "W"); dot(ctx, x + 1, y, "W"); dot(ctx, x, y - 1, "W"); dot(ctx, x, y + 1, "W"); }
        }
        // cloud bands: a dusky top, a pink body and a gold underside lit from the sunset
        const count = Math.min(bands.length, 2 + Math.round(SKY / 28));
        for (let i = 0; i < count; i++) {
          const [u, v, len, speed] = bands[i], y = Math.round(top() + 6 + v * (span() - 14));
          const x = Math.round((((u * LW + clock * speed) % (LW + len * 2)) + (LW + len * 2)) % (LW + len * 2)) - len;
          for (let k = 3; k < len - 3; k++) dot(ctx, x + k, y - 1, "m");
          for (let k = 0; k < len; k++) dot(ctx, x + k, y, "p");
          for (let k = 2; k < len - 5; k++) dot(ctx, x + k, y + 1, k % 7 === 0 ? "W" : "Y");
        }
        // two gulls, flying as a pair, one a little behind and below the other
        const pairX = (((clock * 7) % (LW + 60)) + (LW + 60)) % (LW + 60) - 30, bob = REDUCED ? 0 : Math.round(Math.sin(clock * 0.9) * 2);
        const gy = Math.round(top() + 12 + span() * 0.28) + bob;
        const flap = (k) => (REDUCED ? 0 : Math.floor(clock * 2.6 + k * 0.5) % 2);
        draw(ctx, GULL_PAIR[flap(0)], Math.round(pairX), gy);
        draw(ctx, GULL_PAIR[flap(1)], Math.round(pairX) - 7, gy + 3);
        // the heart kite, tied to the right palm, swaying on its string
        const sway = REDUCED ? 0 : Math.round(Math.sin(clock * 0.7) * 2);
        const kx = Math.round(LW * 0.78) + sway, ky = Math.round(top() + 4 + span() * 0.1);
        const px = LW - 13, py = 22, kbx = kx + 4, kby = ky + 8;
        const steps = Math.max(Math.abs(px - kbx), Math.abs(py - kby));
        for (let i = 2; i <= steps; i++) if (i % 2 === 0) dot(ctx, kbx + ((px - kbx) * i) / steps, kby + ((py - kby) * i) / steps, "W");
        draw(ctx, HEART, kx, ky, { swaps: { p: "Y", m: "O" } });
        for (let i = 0; i < KITE_TAIL.length; i++) {
          const wob = REDUCED ? 0 : Math.round(Math.sin(clock * 3 - i * 0.9) * 1.3);
          dot(ctx, kbx - 1 - Math.floor(i / 2) + wob, ky + 8 + i * 2, "K");
          dot(ctx, kbx - 1 - Math.floor(i / 2) + wob, ky + 9 + i * 2, KITE_TAIL[i]);
        }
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
    giftOffsetY: 10, // put presents in a row at the foot of the cake table
    /* hushed: the party slows to half pace (fewer balloons, sparse sparkles) and the moments are about
       the two animals together. Read as env.intent by the packs. */
    intent: { tone: "hushed", pace: 0.5 },
    /* The goals, in the order of the goals sheet. "trick" is the character's signature goal.
       lanterns and shake are this occasion's own games (below). The engine unlocks pop, fw and the
       rest by id; a built-in this list leaves out still plays its trigger and unlocks nothing. Seven goals.
       Games get a tap in this order, and the cat's and the bunny's tricks take any tap on the grass, so
       "shake" (a glass standing on the grass) must come before "trick". */
    goals: ["wish", "pet", "gifts", "lanterns", "shake", "trick", "topgun"],
    games: {
      lanterns: {
        goal: () => ({ name: "LOVE LANTERNS", desc: `Light ${LANTERN_GOAL} paper lanterns from the basket and send them up` }),
        create: loveLanterns,
      },
      shake: {
        goal: () => ({ name: "TWO STRAWS", desc: "Share a shake, two straws, one heart" }),
        create: twoStraws,
      },
    },
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, cake: CAKE, plate: PLATE, flyer: BIPLANE, table: HB.buildTable("D"), lantern: LANTERN, basket: BASKET },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "crown" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from (the cake's top-left). `candles` returns the slots for
       the years together: 1-7 stick candles, 8 or more one number candle per
       digit, none given 5. They stand on the two ledges of the bottom tier,
       either side of the tower. A third digit stands in front. */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x - 1, y: table.y - 2 };
        const cake = { x: plate.x + 1, y: plate.y - (CAKE_H - 1) };
        return { anchor: cake, parts: [{ sprite: PLATE, ...plate }, { sprite: CAKE, ...cake }] };
      },
      hit: { x: -1, y: 0, w: 38, h: CAKE_H },
      candles(years, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        const FRONT = cy + LEDGE + 1 - 5, BACK = FRONT - 1; // candle tops; a back-row candle stands on the ledge's far row
        if (years && years >= 8) {
          // number candles, one per digit, one on each ledge (a third, for 100+ years, stands in front)
          const digits = String(years).slice(0, 3).split("");
          const xs = digits.length === 1 ? [2] : digits.length === 2 ? [2, 28] : [2, 15, 28];
          digits.forEach((d, i) => out.push({ kind: "digit", ch: d, x: cx + xs[i], y: cy + LEDGE - 10, w: 6, color: i % 2 ? "D" : "m", lit: true }));
        } else {
          const n = years || 5;
          const stripes = ["m", "Y", "p", "D", "R", "L", "S"];
          // flanking the top tier: half the candles on each ledge, one row at pitch 3, or a zig-zag of two rows when four share a side
          const ROW = { 0: [], 1: [[4, FRONT]], 2: [[3, FRONT], [6, FRONT]], 3: [[1, FRONT], [4, FRONT], [7, FRONT]], 4: [[1, FRONT], [3, BACK], [5, FRONT], [7, BACK]] };
          const left = ROW[Math.ceil(n / 2)];
          const right = ROW[Math.floor(n / 2)].map(([x, y]) => [CAKE_W - 2 - x, y]).reverse();
          [...left, ...right].forEach(([x, y], i) => out.push({ kind: "stick", x: cx + x, y, w: 2, color: stripes[i % stripes.length], lit: true }));
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "P", b: "D", c: "g", r: "p", s: "m" }, x: (table) => table.x + 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "O", b: "Y", c: "W", r: "m", s: "R" }, x: (table) => table.x - 1,
        hat: { sprite: CROWN, anchor: "crown" },
        text: () => "A FLOWER CROWN?", color: "p", worn: (c) => `PRETTY ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "m", b: "p", c: "W", r: "Y", s: "R" }, x: (table) => table.x + 27,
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
        `Pixel-art anniversary party: ${c.look} wearing a gold heart tiara, a tall wedding cake with a heart on top, a basket of paper lanterns, a milkshake with two straws, presents, balloons and ${s.label}. ` +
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
        "Tap the milkshake to share a sip",
        "Five sips and the glass is empty",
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
