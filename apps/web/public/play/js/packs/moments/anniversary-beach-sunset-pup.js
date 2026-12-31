/* ==========================================================================
   MOMENT: anniversary + beach-sunset + pup   NAMES IN THE SAND
   A bit of driftwood lies on the smooth sand. Tap it and the two pups paw the recipient's
   name into the beach, one half each, letter by letter. Then a wave runs up and washes the
   name away, and leaves a heart-shaped shell where it was.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const STICK = [".KKKKKKKK.", "KOOROOOROK", ".KKKKKKKK."];
  const SHELL = [
    ".KK.KK.",
    "KpWKpmK",
    "KpmpmmK",
    ".KpmmK.",
    "..KmK..",
    "...K...",
  ];
  const DENT = "rgba(72, 42, 44, 0.62)", LIT = "rgba(255, 226, 190, 0.8)";
  const TOP = 108, SCALE = 2, CELL = 8; // the name's top row, glyph scale, and the step from letter to letter

  HB.packs.moments["anniversary/beach-sunset/pup"] = {
    id: "names-in-the-sand",
    hint: "Psst... tap the driftwood",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const { BOX, plink, hero, pn, cx, after, tick } = HB.anniversaryKit(env);
      // the name's letters, in the sand: an emoji is left out (it is a colour picture, not a dent), and "US" stands in when no letter is left
      const written = HB.params && HB.params.name && HB.font.supports(HB.params.name) ? HB.font.tokens(HB.params.name).filter((c) => HB.font.glyphs[c]).join("").trim() : "";
      const NAME = [...(written || "US")].slice(0, 8);
      const left = () => cx() - Math.round((NAME.length * CELL - 2) / 2);
      const letters = NAME.map((ch, i) => ({ ch, i, reveal: 0 }));
      const half = Math.ceil(NAME.length / 2);
      let phase = "idle", t = 0, waveT = -1, shellT = -1, resend = 0, scratch = 0, washed = false;
      const workers = [];

      const lx = (i) => left() + i * CELL + 3; // a letter's middle column

      function mkWorker(a, list) { return { a, list, k: 0, st: list.length ? "go" : "done", t: 0 }; }

      /* where the wave's foam edge is at column x and time t: it sweeps down the strip, then back out */
      const FRONT0 = 91, FRONT1 = 121, DOWN = 3.6, BACK = 2.6;
      const frontAt = (x) => {
        const k = waveT < DOWN ? waveT / DOWN : 1 - (waveT - DOWN) / BACK;
        return FRONT0 + (FRONT1 - FRONT0) * clamp(k, 0, 1) + (REDUCED ? 0 : Math.sin(x * 0.17 + waveT * 2) * 1.6);
      };

      return {
        click(x, y) {
          const p = pn();
          if (!p || phase !== "idle") return false;
          if (!inBox(x, y, cx() - 12, 107, 24, 12)) return false;
          env.momentFound();
          phase = "write";
          hero.busy(80); p.busy(80);
          workers.push(mkWorker(hero, letters.slice(0, half)), mkWorker(p, letters.slice(half)));
          plink(sfx, BOX[2], 0, 0.07);
          return true;
        },
        update(dt) {
          t += dt;
          tick(dt);
          if (shellT >= 0) shellT += dt;
          const p = pn();
          if (!p || phase === "idle") return;
          hero.busy(2); p.busy(2);
          if (phase === "write") {
            resend -= dt;
            for (const w of workers) {
              const L = w.list[w.k];
              if (w.st === "go") {
                if (w.a.state !== "jump" && resend <= 0) w.a.walkTo(clamp(lx(L.i) - 12, 2, env.LW - 26), false);
                if (Math.abs(w.a.x + 12 - lx(L.i)) < 2.5) { w.st = "carve"; w.t = 0; w.a.face(1); }
              } else if (w.st === "carve") {
                w.t += dt;
                L.reveal = clamp(w.t / (REDUCED ? 0.1 : 0.9), 0, 1);
                if (!REDUCED && (scratch -= dt) <= 0) { scratch = 0.14; sfx.play([{ noise: true, freq: 1100, dur: 0.1, vol: 0.04, q: 0.9 }]); }
                if (w.t > (REDUCED ? 0.15 : 1.1)) {
                  L.reveal = 1; plink(sfx, BOX[(L.i + 1) % BOX.length], 0, 0.06);
                  w.k++; w.st = w.k >= w.list.length ? "done" : "go";
                }
              }
            }
            if (resend <= 0) resend = 0.3;
            if (workers.every((w) => w.st === "done")) {
              phase = "calm";
              after(REDUCED ? 0.1 : 1.2, () => {
                phase = "wave"; waveT = 0;
                env.ground.clearPrints(0, env.LW);
                sfx.play([{ noise: true, freq: 500, dur: 1.4, vol: 0.09, q: 0.4 }]);
                hero.walkTo(clamp(cx() - 40, 2, env.LW - 26), false); p.walkTo(clamp(cx() + 16, 2, env.LW - 26), false);
              });
            }
          } else if (phase === "wave") {
            waveT += dt * (REDUCED ? 8 : 1);
            if (waveT > DOWN * 0.55 && !washed) { washed = true; sfx.play([{ noise: true, freq: 380, dur: 0.9, vol: 0.07, q: 0.4 }]); }
            if (waveT >= DOWN + BACK) {
              phase = "shell"; shellT = 0;
              plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.16); plink(sfx, BOX[4], 0.32); plink(sfx, BOX[5], 0.48);
              burst(cx(), TOP + 4, 10, { colors: ["W", "p", "Y"], min: 6, max: 20, up: 16 });
              hearts(cx(), FEET - 10, 4);
              banner("A HEART REMAINS", "p", 2.8);
              hero.face(1); p.face(-1);
              after(0.6, () => { hero.say("♥", 2.4); p.say("♥", 2.4); });
              after(7, () => { hero.busy(0); p.busy(0); });
            }
          } else if (phase === "shell") {
            if (hero.state !== "jump") { hero.face(1); p.face(-1); }
          }
        },
        drawMid(ctx) {
          const waveOn = phase === "wave";
          if (phase === "idle") {
            draw(ctx, STICK, cx() - 5, 112);
            const f = REDUCED ? 0.1 : (t % 2.6);
            if (f < 0.5) { dot(ctx, cx() + 7, 111, f < 0.25 ? "W" : "Y"); dot(ctx, cx() + 6, 111, "Y"); }
          }
          if (phase !== "idle" && !(shellT >= 0)) {
            for (const L of letters) {
              if (L.reveal <= 0) continue;
              const m = HB.font.marks[L.ch] || {}, rows = Math.ceil(L.reveal * 5);
              // the letter's rows, then its accent (2 rows, a clear row between it and the letter) or its hook (1 row under the foot)
              const parts = [[HB.font.glyphs[L.ch], 0, rows]];
              if (m.up) parts.push([m.up, -3, 2]);
              if (m.down && rows === 5) parts.push([m.down, 5, 1]);
              const x0 = left() + L.i * CELL;
              for (const [g, r0, n] of parts) for (let r = 0; r < n; r++) for (let c = 0; c < 3; c++) {
                if (g[r][c] !== "#") continue;
                const x = x0 + c * SCALE, y = TOP + (r0 + r) * SCALE;
                if (waveOn && y < frontAt(x)) continue; // already under the foam
                dot(ctx, x + 1, y + 2, LIT); dot(ctx, x + 2, y + 1, LIT);
                for (let dy = 0; dy < SCALE; dy++) for (let dx = 0; dx < SCALE; dx++) dot(ctx, x + dx, y + dy, DENT);
              }
            }
          }
          if (waveOn) {
            // wet sand behind the foam, and the foam itself
            const W = env.LW;
            ctx.save();
            ctx.fillStyle = "rgba(110, 70, 80, 0.26)";
            for (let x = 0; x < W; x++) { const f = Math.round(frontAt(x)); ctx.fillRect(x, 92, 1, Math.max(0, f - 92)); }
            ctx.restore();
            for (let x = 0; x < W; x++) {
              const f = Math.round(frontAt(x));
              dot(ctx, x, f, "W"); dot(ctx, x, f - 1, (x + f) % 3 ? "C" : "W");
              if ((x * 7 + f) % 5 === 0) dot(ctx, x, f + 1, "g");
            }
          }
          if (shellT >= 0) {
            const drop = shellT < 0.5 && !REDUCED ? Math.round((0.5 - shellT) * 14) : 0;
            draw(ctx, SHELL, cx() - 3, TOP + 3 - drop);
            if (!REDUCED && Math.floor(env.beat(1.5, 4, t)) % 4 === 0) dot(ctx, cx() + 5, TOP + 2, "W");
          }
        },
        next() {
          if (!pn() || phase !== "idle") return null;
          return [cx(), 113];
        },
      };
    },
  };
})(window.HB);
