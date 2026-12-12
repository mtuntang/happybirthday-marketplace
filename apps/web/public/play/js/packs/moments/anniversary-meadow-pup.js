/* ==========================================================================
   MOMENT: anniversary + meadow + pup   DAISY CHAIN
   A little patch of daisies waits in the middle of the grass. Tap it and the two pups
   each take one end of a long daisy chain in their mouths. Every tap after that, they
   pull: a step each, the chain sagging lower, until their noses meet and a heart pops.
   Hushed: slow steps, music-box notes, nobody shouts.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  // one daisy standing in the grass, 7 x 8
  const DAISY = [
    "..KKK..",
    ".KWWWK.",
    "KWWYWWK",
    ".KWWWK.",
    "..KKK..",
    "...T...",
    "..TT...",
    "...T...",
  ];
  // one link of the chain: a flat daisy head, 5 x 3
  const LINK = [".KWK.", "KWYWK", ".KWK."];
  const HEART = [".KK.KK.", "KWpKpmK", "KpppmmK", ".KpmmK.", "..KmK..", "...K..."];

  const MOUTH_R = 15, MOUTH_L = 8, MOUTH_Y = 9; // the pup's mouth, from its left edge and top
  const REACH = [46, 34, 24, 14, 4];            // mouth to mouth, one entry per pull
  const CHAIN = 58;                              // the chain's length in px

  HB.packs.moments["anniversary/meadow/pup"] = {
    id: "daisy-chain",
    hint: "Psst... tap the daisies",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      let phase = "idle"; // idle, gather, hold, pull, done
      let step = 0, heartT = -1, ringT = -1;
      let sway = 0;

      const heroX = (d) => cx() - d / 2 - MOUTH_R;
      const partX = (d) => cx() + d / 2 - MOUTH_L;
      const mouth = (a) => ({ x: a.x + (a.facing > 0 ? MOUTH_R : MOUTH_L), y: a.y + MOUTH_Y });
      const arrived = () => { const p = pn(); return p && Math.abs(hero.x - heroX(REACH[step])) < 2 && Math.abs(p.x - partX(REACH[step])) < 2; };

      let resend = 0;
      function send() {
        const p = pn(), d = REACH[step];
        hero.walkTo(heroX(d), false);
        if (p) p.walkTo(partX(d), false);
      }

      return {
        click(x, y) {
          const p = pn();
          if (!p) return false;
          if (phase === "idle") {
            if (!inBox(x, y, cx() - 16, FEET - 12, 32, 22)) return false;
            env.momentFound();
            phase = "gather";
            step = 0;
            plink(sfx, BOX[2]);
            hero.busy(30); p.busy(30);
            send();
            return true;
          }
          if (phase === "hold" || phase === "pull") {
            if (!inBox(x, y, cx() - 26, FEET - 20, 52, 34)) return false;
            if (step >= REACH.length - 1) return true;
            step++;
            phase = "pull";
            plink(sfx, BOX[(step + 1) % BOX.length]);
            hero.face(1); p.face(-1);
            send();
            return true;
          }
          return false;
        },
        update(dt) {
          sway += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          if (heartT >= 0) heartT += dt;
          if (ringT >= 0) ringT += dt;
          const p = pn();
          if (!p || phase === "idle" || phase === "done") return;
          hero.busy(2); p.busy(2);
          // the pup's own chase of a passing biplane may take the walk away: ask again while not there
          if (!arrived() && hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; send(); }
          if (arrived()) {
            hero.face(1); p.face(-1);
            if (phase === "gather") { phase = "hold"; plink(sfx, BOX[4], 0, 0.08); hearts(cx(), FEET - 22, 1); }
            else if (phase === "pull" && step === REACH.length - 1) {
              phase = "done";
              heartT = 0;
              after(1.2, () => { ringT = 0; });
              plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.16); plink(sfx, BOX[4], 0.32); plink(sfx, BOX[5], 0.48);
              hearts(cx(), FEET - 24, 4);
              burst(cx(), FEET - 16, 14, { colors: ["W", "p", "Y"], min: 8, max: 26, up: 22 });
              banner("NOSE TO NOSE", "p", 2.6);
              hero.say("♥", 2.2); p.say("♥", 2.2);
              after(0.4, () => { hero.jump(); p.jump(); });
              after(5, () => { hero.busy(0); p.busy(0); });
            } else if (phase === "pull") phase = "hold";
          }
        },
        drawMid(ctx) {
          const t = REDUCED ? 0 : sway;
          if (phase === "idle") {
            [[-9, 4], [-3, 1], [4, 3], [10, 0]].forEach(([dx, dy], i) => {
              const b = Math.round(Math.sin(t * 1.3 + i * 1.7) * 0.6);
              draw(ctx, DAISY, cx() + dx - 3 + b, FEET + dy - 6);
            });
            const tw = REDUCED ? 0.1 : (t % 2.8);
            if (tw < 0.5) { dot(ctx, cx() + 12, FEET - 12, "Y"); dot(ctx, cx() - 12, FEET - 9, "W"); }
          }
          if (ringT >= 0) {
            // the chain settles into a heart on the grass between them
            const n = 16;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2;
              const hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
              if (i / n > Math.min(1, ringT / 1.4)) continue;
              draw(ctx, LINK, cx() + Math.round(hx * 0.75) - 2, FEET + 8 - Math.round(hy * 0.34) - 1);
            }
          }
        },
        drawFront(ctx) {
          const p = pn();
          if (p && (phase === "hold" || phase === "pull" || (phase === "done" && ringT < 0))) {
            const a = mouth(hero), b = mouth(p), d = Math.max(4, Math.abs(b.x - a.x));
            const sag = Math.min(phase === "done" ? 18 : 8, Math.sqrt((3 * d * Math.max(0, CHAIN - d)) / 8));
            const n = 12;
            for (let i = 0; i <= n; i++) {
              const u = i / n;
              const x = a.x + (b.x - a.x) * u, y = Math.min(FEET + 3, a.y + (b.y - a.y) * u + sag * 4 * u * (1 - u));
              if (i % 2 === 0) draw(ctx, LINK, x - 2, y - 1);
              else dot(ctx, x, y, "T");
            }
          }
          if (heartT >= 0 && heartT < 2.6) {
            const rise = Math.min(heartT, 2.6) * 5;
            draw(ctx, HEART, cx() - 3, FEET - 30 - Math.round(rise));
          }
        },
        next() {
          if (!pn() || phase === "done") return null;
          return phase === "idle" ? [cx(), FEET - 4] : [cx(), FEET - 8];
        },
      };
    },
  };
})(window.HB);
