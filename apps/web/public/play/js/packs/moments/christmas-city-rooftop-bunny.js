/* ==========================================================================
   MOMENT: christmas + city-rooftop + bunny   SNOW ANGEL
   A smooth drift waits on the deck. Tap it: the bunny flops into it and sweeps out a snow angel.
   The thump shakes a clump of snow off the wall's cap and it buries the bunny, ears only
   (the joke). The bunny pops out, and the angel it leaves behind gets a halo.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const DRIFT = [
    "......KKKKKK......",
    "....KKWWWWWWKK....",
    "..KKWWCWWWWWWWKK..",
    ".KWWWWWWWWCWWWWWK.",
    "KWWWCWWWWWWWWWWWWK",
    "KCCCCCCCCCCCCCCCCK",
    ".KKKKKKKKKKKKKKKK.",
  ];
  const CLUMP = [
    "...KKKKKKKK...",
    "..KWWWWCWWWK..",
    ".KWWCWWWWWWWK.",
    "KWWWWWWWWWCWWK",
    "KCWWWWWWWWWWCK",
    ".KKKKKKKKKKKK.",
  ];
  const EAR = ["KWK", "KpK", "KpK", "KWK"];
  const CAP_TOP = 82;
  const BELLS = [1319, 1568, 1760, 2093];

  HB.packs.moments["christmas/city-rooftop/bunny"] = {
    id: "snow-angel",
    hint: "Psst... that snow looks very flop-able",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, hero, state, FEET, P } = env;
      const { busy } = HB.packs.sceneries["city-rooftop"].stage;
      const TX = 66, SPOT = TX - 3, PY = FEET - 3;
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      let phase = "ready", resend = 0, cx = 0, T = 0, clump = null, heap = false, print = false, halo = false, fade = false;

      const wing = () => (REDUCED ? 1 : Math.abs(Math.sin(T * 3.2)));
      const shade = (ctx, f) => { ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = P.B; f(); ctx.restore(); };

      function flop() {
        phase = "angel"; T = 0; cx = Math.round(hero.x + 12);
        hero.hide(true);
        print = true;
        sfx.play([{ noise: true, freq: 500, dur: 0.2, vol: 0.12, q: 0.5 }, { freq: 150, dur: 0.15, type: "triangle", vol: 0.1, slide: -60 }]);
        floatText("FLOP!", cx, PY - 14, "W");
        burst(cx, PY, 14, { colors: ["W", "C", "g"], min: 8, max: 26, up: 22 });
        after(REDUCED ? 0.6 : 2.2, () => {
          phase = "fall";
          floatText("UH OH...", cx - 6, CAP_TOP - 6, "Y");
          clump = { y: CAP_TOP, t: 0 };
          sfx.play([{ freq: 400, dur: 0.5, type: "sine", vol: 0.06, slide: -250 }]);
        });
      }
      function bury() {
        phase = "buried"; clump = null; heap = true; T = 0;
        sfx.play([{ noise: true, freq: 350, dur: 0.35, vol: 0.16, q: 0.4 }, { freq: 110, dur: 0.2, type: "triangle", vol: 0.1, slide: -40 }]);
        floatText("FLUMP!", cx, PY - 14, "W");
        burst(cx, PY - 4, 24, { colors: ["W", "C", "W", "g"], min: 12, max: 40, up: 30 });
        after(REDUCED ? 0.6 : 1.8, pop);
      }
      function pop() {
        phase = "pop"; heap = false;
        hero.hide(false);
        hero.jump();
        sfx.play(BELLS.map((freq, i) => ({ freq, dur: 0.2, type: "triangle", vol: 0.08, at: i * 0.09 })));
        burst(cx, PY - 6, 26, { colors: ["W", "C", "g", "Y"], min: 14, max: 44, up: 34 });
        hero.say("BRR!", 1.4);
        halo = true;
        after(0.5, () => { hero.walkTo(cx + 22); banner("SNOW ANGEL!", "C", 2.6); hearts(cx, PY - 14, 5); busy.fill(4); });
        after(4.4, () => { fade = true; });
        after(5.6, () => { print = false; halo = false; fade = false; hero.busy(0); phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !inBox(x, y, TX - 4, FEET - 12, 26, 18)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1568, dur: 0.1, type: "triangle", vol: 0.08 }, { freq: 1760, dur: 0.14, type: "triangle", vol: 0.08, at: 0.08 }]);
          floatText("FLUFFY!", TX + 9, FEET - 16, "C");
          return true;
        },
        update(dt) {
          T += dt;
          const due = timers.filter((q) => (q.s -= dt) <= 0);
          for (const q of due) { timers.splice(timers.indexOf(q), 1); q.fn(); }
          if (phase === "ready") return;
          hero.busy(2);
          if (phase === "walk" && (resend -= dt) <= 0) {
            resend = 0.3;
            if (Math.abs(hero.x - SPOT) < 3 && hero.state === "idle") { phase = "hop"; hero.face(1); hero.jump(); after(REDUCED ? 0.1 : 0.45, flop); }
            else if (hero.state !== "jump") hero.walkTo(SPOT + 1.3 * Math.sign(SPOT - hero.x));
          }
          if (clump) {
            clump.t += dt; clump.y = REDUCED ? PY - 6 : CAP_TOP + (PY - 6 - CAP_TOP) * Math.min(1, (clump.t / 0.8) ** 2);
            if (clump.t >= (REDUCED ? 0.05 : 0.8)) bury();
          }
          // the reward's print brings the bunny back mid-act: end it where it stands
          if (["angel", "fall", "buried"].includes(phase) && !hero.away) { timers.length = 0; clump = null; heap = false; print = false; halo = false; hero.busy(0); phase = "ready"; }
        },
        drawMid(ctx) {
          if (!print) {
            draw(ctx, DRIFT, TX, FEET - 6);
            if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, TX + 12 + i, FEET - 9 + j, i || j ? "W" : "Y");
            return;
          }
          if (fade && !REDUCED && Math.floor(env.beat(10, 2)) % 2) return;
          const a = wing();
          shade(ctx, () => {
            const fill = (x, y) => ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
            for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 9) fill(cx + x, PY + 1 + y);       // body
            for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if ((x * x) / 9 + (y * y) / 4 <= 1) fill(cx + x, PY - 5 + y); // head
            for (const s of [-1, 1]) {
              for (let y = 0; y < 5; y++) { fill(cx + s * 2, PY - 10 + y); fill(cx + s * 2 + s, PY - 10 + y); }                       // ears
              for (let k = 0; k <= 8; k++) { const x = 3 + k * (0.4 + a * 0.55), y = 1 + 3 * (1 - a) * (k / 8) - a * k * 0.5; fill(cx + s * x, PY + y); fill(cx + s * x, PY + y + 1); fill(cx + s * x, PY + y + 2); fill(cx + s * x + s, PY + y + 1); } // wings
              for (let k = 0; k <= 5; k++) { fill(cx + s * (1 + k * (0.3 + a * 0.5)), PY + 3 + k); fill(cx + s * (1 + k * (0.3 + a * 0.5)) + s, PY + 3 + k); } // legs
            }
          });
          if (phase === "angel") { draw(ctx, [".KK.", "KWWK", "KpWK", ".KK."], cx - 2, PY - 8); }
          if (halo) { for (let x = -3; x <= 3; x++) { dot(ctx, cx + x, PY - 14 + (Math.abs(x) === 3 ? 1 : 0), "Y"); dot(ctx, cx + x, PY - 15 + (Math.abs(x) === 3 ? 1 : 0), x % 2 ? "O" : "Y"); } }
        },
        drawFront(ctx) {
          if (clump) draw(ctx, CLUMP, cx - 7, clump.y);
          if (heap) {
            const wob = REDUCED ? 0 : Math.round(Math.sin(T * 14));
            draw(ctx, EAR, cx - 5 + wob, PY - 12);
            draw(ctx, EAR, cx + 2 - wob, PY - 12);
            draw(ctx, CLUMP, cx - 7, PY - 6);
          }
        },
        next() { return phase === "ready" ? [TX + 9, FEET - 3] : null; },
      };
    },
  };
})(window.HB);
