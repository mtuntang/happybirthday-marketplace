/* ==========================================================================
   MOMENT: anniversary + city-rooftop + cat   CATCH THE GLINT
   A gold ring lies on the deck. Tap it: it throws a spot of light and both cats chase it from
   opposite sides until they bonk heads, which wakes the water tower and annoys the mice at their
   movie (the joke). The light settles between them and spreads into a heart they purr in.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const RING = ["..KCK..", ".KCWCK.", "..KOK..", ".KOYOK.", "KOK.KOK", "KOK.KOK", ".KOOOK."];
  const HEART = [
    ".KKK...KKK.",
    "KWWWK.KWWWK",
    "KWpWWKWWWpK",
    "KWpWWWWWWWK",
    ".KWWWWWWWK.",
    "..KWWWWWK..",
    "...KWWWK...",
    "....KWK....",
    ".....K.....",
  ];
  const PURR = [330, 262, 330, 262, 392, 330, 262];

  HB.packs.moments["anniversary/city-rooftop/cat"] = {
    id: "catch-the-glint",
    hint: "Psst... something small is sparkling on the deck",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, state, FEET } = env;
      const { BOX, plink, hero, pn, after, tick } = HB.anniversaryKit(env);
      const { busy, winAt, tank } = HB.packs.sceneries["city-rooftop"].stage;
      const C = () => Math.round(env.LW * 0.5) + 22;
      const CHASE = 3.4;
      let phase = "ready", resend = 0, T = 0, spot = null, heart = 0, bonked = false;

      const dotX = () => C() + (REDUCED ? 0 : Math.sin(T * 3.4) * 30 * Math.max(0, 1 - T / CHASE));
      const goal = (who) => (who ? C() - 1 : C() - 20);
      const there = () => { const p = pn(); return Math.abs(hero.x - goal(0)) < 3 && Math.abs(p.x - goal(1)) < 3 && hero.state === "idle" && p.state === "idle"; };

      function start() {
        phase = "chase"; T = 0;
        sfx.play([{ freq: 2093, dur: 0.1, type: "square", vol: 0.05 }, { freq: 2637, dur: 0.14, type: "square", vol: 0.05, at: 0.08 }]);
        floatText("GLINT!", C(), FEET - 18, "Y");
        hero.say("!", 1); pn().say("!", 1);
      }
      function bonk() {
        phase = "bonk"; bonked = true;
        const p = pn();
        hero.jump(); p.jump();
        sfx.play([{ freq: 160, dur: 0.14, type: "square", vol: 0.12, slide: -70 }, { freq: 1200, dur: 0.1, type: "triangle", vol: 0.06, at: 0.1 }]);
        floatText("BONK!", C(), hero.y - 8, "Y");
        burst(C() - 8, hero.y + 2, 12, { colors: ["Y", "W"], min: 12, max: 30, up: 16 });
        const w = winAt(5);
        floatText("SHH, MOVIE!", w.x + 5, w.y - 6, "W"); busy[5] = 4;
        tank.wake = 3;
        after(1.2, () => { hero.say("OW!", 1); p.say("OW!", 1); });
        after(2.6, settle);
      }
      function settle() {
        phase = "heart"; heart = 0;
        sfx.play([523, 659, 784, 1047].map((freq, i) => ({ freq, dur: 0.4, type: "sine", vol: 0.07, at: i * 0.12 })));
        hero.face(1); pn().face(-1);
        banner("PURRFECT PAIR", "p", 2.8);
        hearts(C(), hero.y - 6, 6);
        sfx.play(PURR.map((freq, i) => ({ freq, dur: 0.18, type: "sawtooth", vol: 0.03, at: 0.5 + i * 0.2 })));
        after(1.4, () => { hero.say("PURRR", 2); pn().say("PURRR", 2); });
        after(5.4, () => { hero.busy(0); pn().busy(0); phase = "ready"; heart = 0; bonked = false; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, C() - 6, FEET - 9, 15, 13)) return false;
          env.momentFound();
          phase = "gather";
          plink(sfx, BOX[3]);
          return true;
        },
        update(dt) {
          tick(dt); T += dt;
          const p = pn();
          if (phase === "ready" || !p) return;
          hero.busy(2); p.busy(2);
          if (phase === "heart") heart = Math.min(1, heart + dt * 1.5);
          if (phase === "gather" && (resend -= dt) <= 0) {
            resend = 0.3;
            if (Math.abs(hero.x - (C() - 36)) < 3 && Math.abs(p.x - (C() + 22)) < 3 && hero.state === "idle" && p.state === "idle") { hero.face(1); p.face(-1); start(); }
            else if (hero.state !== "jump") { hero.walkTo(C() - 36 + 1.3 * Math.sign(C() - 36 - hero.x)); p.walkTo(C() + 22 + 1.3 * Math.sign(C() + 22 - p.x)); }
          }
          if (phase === "chase") {
            if ((resend -= dt) <= 0) {
              resend = 0.2;
              const d = dotX();
              if (REDUCED || T > CHASE) { if (there()) { bonk(); return; } hero.walkTo(goal(0) + 1.3 * Math.sign(goal(0) - hero.x), true); p.walkTo(goal(1) + 1.3 * Math.sign(goal(1) - p.x), true); }
              else { hero.walkTo(Math.min(d - 20, goal(0) + 18), true); p.walkTo(Math.max(d - 2, goal(1) - 14), true); hero.face(d > hero.x + 12 ? 1 : -1); p.face(d > p.x + 12 ? 1 : -1); }
            }
          }
        },
        drawMid(ctx) {
          if (phase === "ready" || phase === "gather") {
            draw(ctx, RING, C() - 3, FEET - 5);
            if (phase === "ready" && (REDUCED || Math.floor(state.t * 1.5) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, C() + 6 + i, FEET - 6 + j, i || j ? "W" : "Y");
          }
        },
        drawFront(ctx) {
          if (phase === "heart" && heart > 0) {
            const k = REDUCED || heart >= 1 ? 1 : heart;
            ctx.save(); ctx.globalAlpha = k;
            draw(ctx, HEART, C() - 5, FEET - 36 + Math.round((1 - k) * 6) - (REDUCED ? 0 : Math.round(Math.sin(state.t * 3))), { swaps: { W: Math.floor(state.t * 3) % 2 && !REDUCED ? "p" : "W" } });
            ctx.restore();
          }
          if (phase === "chase" || phase === "bonk") {
            const x = Math.round(phase === "chase" ? dotX() : C()), y = FEET - 1 + (phase === "chase" && !REDUCED ? Math.round(Math.sin(T * 12) * 1) : 0);
            ctx.save(); ctx.globalAlpha = 0.28;
            for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) if (Math.abs(i) + Math.abs(j) * 1.5 < 4) dot(ctx, x + i, y + j, "Y");
            ctx.restore();
            dot(ctx, x, y, "W"); dot(ctx, x - 1, y, "Y"); dot(ctx, x + 1, y, "Y"); dot(ctx, x, y - 1, "Y"); dot(ctx, x, y + 1, "Y");
          }
        },
        next() { return phase === "ready" && pn() ? [C(), FEET - 3] : null; },
      };
    },
  };
})(window.HB);
