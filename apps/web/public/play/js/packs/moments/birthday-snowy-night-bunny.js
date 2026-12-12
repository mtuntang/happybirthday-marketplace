/* ==========================================================================
   MOMENT: birthday + snowy-night + bunny   SNOW BUNNY CHOIR
   Every hop leaves a tiny snow bunny in the drift behind. At five they come to
   life, binky in time and sing the last bar of the birthday song, then melt
   into a puff of flakes (and hop again for the next five).
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BUNNY = [
    ".K...K.",
    "KWK.KWK",
    "KpK.KpK",
    ".KWWWK.",
    "KWWWWWK",
    "KWKWKWK",
    "KWWpWWK",
    ".KWWWK.",
    "..KKK..",
  ];
  const NOTES = [523, 523, 587, 523, 698, 659]; // "...happy birthday to you" (C C D C F E)
  const SYL = ["HAP", "PY", "BIRTH", "DAY", "TO", "YOU"];
  const PLOP = [{ noise: true, freq: 700, dur: 0.07, vol: 0.1, q: 0.7 }, { freq: 330, dur: 0.07, type: "triangle", vol: 0.06 }];
  const N = 5, GAP = 11, BEAT = 0.34;

  HB.packs.moments["birthday/snowy-night/bunny"] = {
    id: "snow-bunny-choir",
    hint: "Psst... every hop leaves a little snow bunny behind",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, draw, dot, REDUCED } = env;
      const bunnies = [];                 // { x, born }
      let phase = "build", t = 0, songT = 0, found = false, dissolve = 0; // build -> sing -> melt

      const room = () => [10, env.table.x - 36];

      function leave(e) {
        if (phase !== "build" || e.who !== "hero" || !e.hop) return;
        const [lo, hi] = room();
        const x = Math.round(env.clamp(e.x - hero.facing * 13, lo, hi));
        if (bunnies.some((b) => Math.abs(b.x - x) < GAP)) return;
        bunnies.push({ x, born: t });
        bunnies.sort((a, b) => a.x - b.x);
        burst(x, FEET - 4, 7, { min: 8, max: 25, up: 15, colors: ["W", "C", "g"] });
        sfx.play(PLOP);
        env.floatText(bunnies.length + "/" + N, x, FEET - 14, "C", { life: 0.9 });
        if (!found) { found = true; env.momentFound(); }
        if (bunnies.length === N) setTimeout(sing, REDUCED ? 100 : 800);
      }
      env.on("step", leave);

      function sing() {
        phase = "sing"; songT = 0;
        banner("SNOW CHOIR!", "C", 3.2, true);
        hero.busy(4); hero.say("ALL TOGETHER!", 1.4);
      }

      HB.packs.moments["birthday/snowy-night/bunny"].peek = () => ({ phase, n: bunnies.length, songT: +songT.toFixed(2) });

      let lastNote = -1;
      return {
        update(dt) {
          t += dt;
          if (phase === "sing") {
            songT += dt;
            hero.busy(2);
            const k = Math.floor(songT / BEAT);
            if (k !== lastNote && k < NOTES.length) {
              lastNote = k;
              sfx.play([{ freq: NOTES[k], dur: BEAT * 0.8, type: "triangle", vol: 0.13 }, { freq: NOTES[k] * 2, dur: BEAT * 0.5, type: "sine", vol: 0.04 }]);
              env.floatText(SYL[k], bunnies[k % bunnies.length].x, FEET - 22, k % 2 ? "p" : "Y", { life: 0.7 });
              if (k === NOTES.length - 1) hero.jump();
            }
            if (songT > BEAT * (NOTES.length + 1.5)) {
              phase = "melt"; dissolve = 0;
              for (const b of bunnies) burst(b.x, FEET - 8, 14, { min: 12, max: 40, up: 30, colors: ["W", "C", "g", "Y"] });
              sfx.play([523, 659, 784, 1047].map((freq, i) => ({ freq, dur: 0.1, type: "triangle", vol: 0.09, at: i * 0.07 })));
              bunnies.length = 0;
              lastNote = -1;
              setTimeout(() => { phase = "build"; }, 1200);
            }
          }
        },

        drawMid(ctx) {
          for (let i = 0; i < bunnies.length; i++) {
            const b = bunnies[i];
            const pop = Math.min(1, (t - b.born) / 0.25);
            let lift = 0;
            if (phase === "sing" && !REDUCED) {
              const u = (songT / BEAT + i * 0.0) % 1;
              lift = Math.max(0, Math.round(Math.sin(u * Math.PI) * 5));
            } else if (!REDUCED) lift = Math.floor((t - b.born) * 4) % 8 === 0 ? 1 : 0;
            const y = FEET - 9 - lift + Math.round((1 - pop) * 4);
            draw(ctx, BUNNY, b.x - 3, y + 2);
            if (phase === "sing" && Math.floor(songT / BEAT) < NOTES.length) {
              const open = REDUCED || (songT / BEAT) % 1 < 0.75;
              if (open) { dot(ctx, b.x, y + 8, "K"); dot(ctx, b.x - 1, y + 8, "K"); dot(ctx, b.x, y + 9, "R"); }
            }
            dot(ctx, b.x - 1, y + 11 - 0, "g"); dot(ctx, b.x + 1, y + 11, "g"); // a snow base
          }
        },

        next() {
          if (phase !== "build") return null;
          const [lo, hi] = room();
          const slots = [0.1, 0.28, 0.46, 0.64, 0.82].map((f) => Math.round(lo + (hi - lo) * f));
          const slot = slots.find((s) => !bunnies.some((b) => Math.abs(b.x - s) < GAP + 4)) || slots[0];
          return [slot + hero.facing * 0, GROUND + 12];
        },
      };
    },
  };
})(window.HB);
