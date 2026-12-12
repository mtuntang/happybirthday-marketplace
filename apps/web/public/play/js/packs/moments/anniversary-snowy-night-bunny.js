/* ==========================================================================
   MOMENT: anniversary + snowy-night + bunny   HEART TRACKS
   A faint dotted heart glints in the snow. Tap it and the two bunnies go to opposite ends of
   the clearing and hop toward each other; the tracks they leave trace the two halves of a
   heart, and close where they meet.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  const DENT = "rgba(40, 28, 92, 0.8)", RIM = "rgba(244, 238, 255, 1)";
  const CY = 112, SX = 1.25, SY = 0.4; // the heart's middle row, and its scale over the 16 x 17 curve
  const OUT = 50, IN = 13;             // each bunny's centre starts this far from the middle and ends this close

  /* the left half of the heart, from the notch at the top, round the lobe, down to the tip.
     The right half mirrors it. A point is the centre of one pair of tracks. The bunny hops inward
     and its tracks land just ahead of its nose, on both the upper and the lower edge of the heart
     at once: every point whose x is no further in than where the bunny has reached. */
  const HALF = (() => {
    const pts = [], N = 48;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI;
      const hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      pts.push({ x: -hx * SX, y: Math.min(119, CY - hy * SY) });
    }
    return pts;
  })();

  HB.packs.moments["anniversary/snowy-night/bunny"] = {
    id: "heart-tracks",
    hint: "Psst... tap the sparkling heart in the snow",
    create(env) {
      const { REDUCED, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      let t = 0, phase = "idle", resend = 0, uH = 0, uP = 0, glowT = -1, lastTick = 0;

      const cH = () => hero.x + hero.width / 2;
      const cP = (p) => p.x + p.width / 2;
      const startH = () => cx() - OUT, endH = () => cx() - IN;
      const startP = () => cx() + OUT, endP = () => cx() + IN;
      const goto = (a, c) => a.walkTo(clamp(c - 12, 2, env.LW - 26), false);
      const reach = (a, c) => Math.abs(a.x + 12 - c) < 2.5;

      function mark(ctx, x, y) {
        dot(ctx, x, y, DENT); dot(ctx, x + 1, y, DENT); dot(ctx, x, y + 1, DENT); dot(ctx, x + 1, y + 1, DENT);
        dot(ctx, x - 1, y - 1, RIM); dot(ctx, x, y - 1, RIM);
      }

      return {
        click(x, y) {
          const p = pn();
          if (!p || phase !== "idle") return false;
          if (!inBox(x, y, cx() - 24, 104, 48, 16)) return false;
          env.momentFound();
          phase = "go";
          hero.busy(60); p.busy(60);
          goto(hero, startH()); goto(p, startP());
          plink(sfx, BOX[2], 0, 0.07);
          return true;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          if (glowT >= 0) glowT += dt;
          const p = pn();
          if (!p || phase === "idle" || phase === "done") return;
          hero.busy(2); p.busy(2);
          if (phase === "go") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; goto(hero, startH()); goto(p, startP()); }
            if (reach(hero, startH()) && reach(p, startP())) {
              phase = "wait"; hero.face(1); p.face(-1);
              after(REDUCED ? 0.1 : 1.0, () => { phase = "hop"; goto(hero, endH()); goto(p, endP()); plink(sfx, BOX[3], 0, 0.07); });
            }
          } else if (phase === "hop") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; goto(hero, endH()); goto(p, endP()); }
            const nh = clamp((cH() - startH()) / (endH() - startH()), 0, 1), np = clamp((startP() - cP(p)) / (startP() - endP()), 0, 1);
            // a soft tick each time a new pair of tracks goes down
            if (Math.floor(nh * 14) !== lastTick) { lastTick = Math.floor(nh * 14); plink(sfx, BOX[(lastTick + 1) % BOX.length], 0, 0.035); }
            uH = Math.max(uH, nh); uP = Math.max(uP, np);
            if (reach(hero, endH()) && reach(p, endP())) {
              uH = 1; uP = 1; phase = "done"; glowT = 0;
              hero.face(1); p.face(-1);
              plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.16); plink(sfx, BOX[4], 0.32); plink(sfx, BOX[5], 0.48);
              hearts(cx(), FEET - 16, 4);
              burst(cx(), CY, 12, { colors: ["W", "C", "p"], min: 6, max: 22, up: 14 });
              banner("HEART TRACKS", "p", 2.6);
              hero.say("♥", 2.4); p.say("♥", 2.4);
              after(0.5, () => { hero.jump(); });
              after(0.9, () => { p.jump(); });
              after(7, () => { hero.busy(0); p.busy(0); });
            }
          }
        },
        drawMid(ctx) {
          const X = cx();
          if (phase === "idle") {
            // the heart to come, as a ring of faint glints
            for (let i = 0; i < HALF.length; i += 4) {
              const q = HALF[i], tw = REDUCED ? 0.1 : ((t + i * 0.23) % 3);
              if (tw < 0.45) { dot(ctx, X + q.x, q.y, "W"); dot(ctx, X - q.x, q.y, "W"); }
              else { dot(ctx, X + q.x, q.y, "C"); dot(ctx, X - q.x, q.y, "C"); }
            }
            return;
          }
          const xH = -18 + 18 * uH, xP = -18 + 18 * uP;
          for (const q of HALF) if (q.x <= xH + 0.01) mark(ctx, Math.round(X + q.x), Math.round(q.y));
          for (const q of HALF) if (q.x <= xP + 0.01) mark(ctx, Math.round(X - q.x) - 1, Math.round(q.y));
          if (glowT >= 0 && !REDUCED) {
            // the closed heart catches the light: a slow shimmer round it
            const k = Math.floor(glowT * 12) % HALF.length;
            for (const j of [k, (k + 1) % HALF.length]) { dot(ctx, X + HALF[j].x, HALF[j].y - 1, "W"); dot(ctx, X - HALF[j].x, HALF[j].y - 1, "W"); }
          }
        },
        next() {
          if (!pn() || phase !== "idle") return null;
          return [cx(), CY];
        },
      };
    },
  };
})(window.HB);
