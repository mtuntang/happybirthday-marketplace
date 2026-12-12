/* ==========================================================================
   MOMENT: anniversary + snowy-night + pup   SNOW ANGELS
   Two sparkles in the snow ask to be tapped. The pups flop down side by side and sweep out
   a snow angel each, swish by swish. When both are done, the marks between them join into a
   heart, as it looks from above.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  const SWISHES = 3; // each pup sweeps its arms this many times
  const AY = 112;    // the angels' middle row

  HB.packs.moments["anniversary/snowy-night/pup"] = {
    id: "snow-angels",
    hint: "Psst... tap the sparkling snow",
    create(env) {
      const { REDUCED, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      let t = 0, phase = "idle", swish = 0, pT = 0, resend = 0, heartT = -1, done = false;

      const heroC = () => cx() - 22, partC = () => cx() + 22; // where each angel lies (its middle column)
      const heroSpot = () => heroC() - 12, partSpot = () => partC() - 12;
      const at = (a, x) => Math.abs(a.x - x) < 2.5;

      /* one angel from above, grown in three stages: body, arms half-raised, arms swept wide. The
         dent is a darker shade of the snow with a pale rim on its lit (top-left) edge. */
      const DENT = "rgba(46, 34, 96, 0.55)", RIM = "rgba(236, 228, 255, 0.85)";
      function angel(ctx, ax, stage) {
        const put = (x, y, rim) => { dot(ctx, ax + x, AY + y, DENT); if (rim) dot(ctx, ax + x - 1, AY + y - 1, RIM); };
        // head
        for (let y = -6; y <= -4; y++) for (let x = -1; x <= 1; x++) put(x, y, y === -6 && x === -1);
        // gown: widens toward the feet
        for (let y = -3; y <= 2; y++) { const w = 1 + Math.floor((y + 3) / 2.5); for (let x = -w; x <= w; x++) put(x, y, x === -w && y % 2 === 0); }
        // legs, apart
        for (let i = 1; i <= 3; i++) { put(-2 - Math.floor(i / 2), 2 + i, i === 1); put(2 + Math.floor(i / 2), 2 + i, false); }
        // wings: the arms sweep from along the body up overhead; the swept fan is the imprint
        const top = [1.0, 1.8, 2.5][Math.min(2, stage - 1)];
        for (const side of [-1, 1]) {
          for (let a = 0.25; a <= top; a += 0.1) {
            for (let r = 2; r <= 10; r++) {
              const x = Math.round(side * (1 + Math.sin(a) * r)), y = Math.round(-3 + Math.cos(a) * r * 0.62);
              put(x, y, side < 0 && Math.abs(a - top) < 0.12);
            }
          }
        }
      }

      const heartPts = (() => {
        const pts = [];
        for (let i = 0; i < 90; i++) {
          const a = (i / 90) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
          pts.push({ x: hx * 0.7, y: -hy * 0.44 + 112, d: Math.abs(a - Math.PI) });
        }
        return pts;
      })();

      return {
        click(x, y) {
          const p = pn();
          if (!p || phase !== "idle") return false;
          if (!inBox(x, y, heroC() - 14, 104, 28, 16) && !inBox(x, y, partC() - 14, 104, 28, 16) && !inBox(x, y, cx() - 10, 104, 20, 16)) return false;
          env.momentFound();
          phase = "go";
          hero.busy(40); p.busy(40);
          hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false);
          plink(sfx, BOX[2], 0, 0.07);
          return true;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          const p = pn();
          if (!p || phase === "idle" || done && phase === "done") return;
          hero.busy(2); p.busy(2);
          if (phase === "go") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false); }
            if (at(hero, heroSpot()) && at(p, partSpot())) {
              phase = "flop"; pT = 0; hero.face(1); p.face(-1);
              hero.jump(); p.jump();
              plink(sfx, BOX[0], 0, 0.08);
              sfx.play([{ noise: true, freq: 300, dur: 0.18, vol: 0.1, q: 0.6 }]);
            }
          } else if (phase === "flop") {
            pT += dt;
            // each swish: both step out and back; the angel grows one stage when it ends
            const per = REDUCED ? 0.2 : 1.5;
            const k = Math.floor(pT / per);
            if (k > swish && swish < SWISHES) {
              swish = k;
              plink(sfx, BOX[swish], 0, 0.07);
              burst(heroC(), FEET + 4, 6, { colors: ["W", "C"], min: 6, max: 18, up: 10 });
              burst(partC(), FEET + 4, 6, { colors: ["W", "C"], min: 6, max: 18, up: 10 });
              if (swish < SWISHES) { const d = swish % 2 ? 6 : -6; hero.walkTo(heroSpot() + d, false); p.walkTo(partSpot() - d, false); }
            }
            if (swish === 0 && pT > 0.9) { swish = 0; }
            if (pT > per * (SWISHES + 0.4)) {
              phase = "heart"; heartT = 0;
              hero.walkTo(heroSpot() - 4, false); p.walkTo(partSpot() + 4, false);
              hearts(cx(), FEET - 14, 3);
              plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.15); plink(sfx, BOX[4], 0.3); plink(sfx, BOX[5], 0.45);
              banner("ANGELS TOGETHER", "p", 2.6);
              after(1.0, () => { hero.say("♥", 2.2); p.say("♥", 2.2); });
              after(7, () => { hero.busy(0); p.busy(0); phase = "done"; done = true; });
            }
          } else if (phase === "heart") {
            heartT += dt;
            if (heroC() && hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.4; hero.face(1); p.face(-1); }
          }
        },
        drawMid(ctx) {
          const stage = phase === "idle" || phase === "go" ? 0 : phase === "flop" ? Math.min(SWISHES, Math.max(1, swish + (REDUCED ? 1 : 0))) : SWISHES;
          if (stage > 0) { angel(ctx, heroC(), stage); angel(ctx, partC(), stage); }
          if (phase === "idle") {
            // two glints, one over each place an angel could lie
            const tw = REDUCED ? 0.1 : (t % 2.6);
            [[heroC() + 4, AY - 2], [partC() - 3, AY + 3], [cx(), AY + 5]].forEach(([x, y], i) => {
              const f = REDUCED ? 0.1 : ((t + i * 0.8) % 2.6);
              if (f < 0.5) { dot(ctx, x, y, f < 0.25 ? "W" : "C"); if (f > 0.1 && f < 0.4) { dot(ctx, x - 1, y, "W"); dot(ctx, x + 1, y, "W"); dot(ctx, x, y - 1, "W"); dot(ctx, x, y + 1, "W"); } }
            });
          }
          if (heartT >= 0) {
            const reach = REDUCED ? 4 : heartT * 1.3;
            for (const q of heartPts) {
              if (q.d > reach) continue;
              const x = cx() + q.x, y = q.y;
              dot(ctx, x, y, "m"); dot(ctx, x + 1, y, "m"); dot(ctx, x - 1, y - 1, "p");
              if (!REDUCED && Math.floor(t * 2 + q.d * 4) % 9 === 0) dot(ctx, x, y - 1, "W");
            }
          }
        },
        next() {
          if (!pn() || phase !== "idle") return null;
          return [cx(), AY];
        },
      };
    },
  };
})(window.HB);
