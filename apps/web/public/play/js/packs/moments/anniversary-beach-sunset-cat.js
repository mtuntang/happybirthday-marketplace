/* ==========================================================================
   MOMENT: anniversary + beach-sunset + cat   THE CATCH
   A ring of ripples shimmers just off the shore. Tap it: one cat waits at the waterline while
   its partner watches from the dry sand; a fish leaps and the cat jumps and catches it, carries
   it over and lays it at its partner's paws. Then the two sit and watch the sun go down.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  // a fish facing left (head on the left, eye, tail fin on the right), 9 x 5
  const FISH = [
    "..KKKK.K.",
    ".KSSSSKKK",
    "KSWKSSSKK",
    ".KSBBBKKK",
    "..KKKK.K.",
  ];
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const MOUTH_R = 15, MOUTH_L = 8, MOUTH_Y = 9;
  const RY = 86; // the ripples' row, on the water just off the shore

  HB.packs.moments["anniversary/beach-sunset/cat"] = {
    id: "the-catch",
    hint: "Psst... tap the ripples in the water",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      const rx = () => cx() + 8;
      let t = 0, phase = "idle", resend = 0, flightT = -1, carry = false, laid = null, glow = 0, jumped = false, ph = 0;

      const heroSpot = () => rx() - 12, partSpot = () => rx() - 46;
      const near = (a, x) => Math.abs(a.x - x) < 2.5;
      const mouth = (a) => ({ x: a.x + (a.facing > 0 ? MOUTH_R : MOUTH_L), y: a.y + MOUTH_Y });
      const FLIGHT = REDUCED ? 0.6 : 1.4;

      return {
        click(x, y) {
          const p = pn();
          if (!p || phase !== "idle") return false;
          if (!inBox(x, y, rx() - 14, RY - 8, 28, 14)) return false;
          env.momentFound();
          phase = "go";
          hero.busy(80); p.busy(80);
          hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false);
          plink(sfx, BOX[2], 0, 0.07);
          return true;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          if (phase === "watch" || phase === "give") glow = Math.min(1, glow + dt / 7);
          const p = pn();
          if (!p || phase === "idle") return;
          hero.busy(2); p.busy(2);
          if (phase === "go") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false); }
            if (near(hero, heroSpot()) && near(p, partSpot())) {
              phase = "wait"; ph = 0; hero.face(-1); p.face(1);
              after(REDUCED ? 0.2 : 2.4, () => { phase = "leap"; flightT = 0; jumped = false; plink(sfx, BOX[3], 0, 0.08); sfx.play([{ noise: true, freq: 900, dur: 0.25, vol: 0.07, q: 0.5 }]); });
            }
          } else if (phase === "wait") {
            ph += dt;
            hero.face(-1); p.face(1);
          } else if (phase === "leap") {
            flightT += dt;
            hero.face(-1);
            if (!jumped && flightT > FLIGHT * 0.55) { jumped = true; hero.jump(); }
            if (flightT >= FLIGHT) {
              phase = "carry"; carry = true; flightT = -1;
              plink(sfx, BOX[0]); plink(sfx, BOX[4], 0.1);
              burst(hero.headX, hero.y + 8, 8, { colors: ["W", "C", "S"], min: 8, max: 24, up: 16 });
              banner("THE CATCH!", "Y", 2.2);
              hero.say("♥", 1.6);
            }
          } else if (phase === "carry") {
            const gx = clamp(p.x + 24, 2, env.LW - 26);
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(gx, false); }
            p.face(1);
            if (near(hero, gx) && hero.state !== "jump") {
              phase = "give"; carry = false;
              laid = { x: p.x + 20, y: FEET - 4, t: 0 };
              hero.face(-1); p.face(1);
              plink(sfx, BOX[2]); plink(sfx, BOX[4], 0.14);
              hearts(p.headX, p.y - 2, 3);
              p.say("♥", 2.2);
              after(1.6, () => { banner("SUNSET FOR TWO", "p", 2.8); hero.face(-1); p.face(-1); phase = "watch"; plink(sfx, BOX[5], 0, 0.06); });
              after(9, () => { hero.busy(0); p.busy(0); });
            }
          } else if (phase === "give" || phase === "watch") {
            if (phase === "watch") { hero.face(-1); p.face(-1); }
            if (laid) laid.t += dt;
          }
        },
        drawBack(ctx) {
          // the golden hour: a warm dither over the sea and the low sky, deeper toward the horizon
          if (glow > 0) {
            const W = env.LW;
            for (let y = 46; y < 90; y++) {
              const k = clamp(1 - Math.abs(y - 62) / 30, 0, 1), s = Math.round(k * 6 * glow);
              if (s <= 0) continue;
              for (let x = 0; x < W; x++) if (BAYER[y & 3][x & 3] < s) dot(ctx, x, y, y < 62 ? "O" : "R");
            }
          }
        },
        drawMid(ctx) {
          // ripples: two rings that open and close on the water
          if (phase === "idle" || phase === "go" || phase === "wait") {
            const k = REDUCED ? 0.5 : (t * 0.6) % 1, k2 = (k + 0.5) % 1;
            for (const q of [k, k2]) {
              const r = 2 + Math.round(q * 8);
              const col = q < 0.5 ? "W" : "C";
              for (let x = -r; x <= r; x += 1) { const a = x / r, dy = Math.round(Math.sqrt(Math.max(0, 1 - a * a)) * r * 0.3); dot(ctx, rx() + x, RY - dy, col); if (Math.abs(x) > r * 0.4) dot(ctx, rx() + x, RY + dy, col); }
            }
            dot(ctx, rx(), RY - 1, "K"); dot(ctx, rx() + 1, RY - 2, "K");
          }
          if (laid) {
            // the fish at the partner's paws, a glint on its scale
            draw(ctx, FISH, laid.x - 4, laid.y - 2);
            if (!REDUCED && Math.floor(t * 1.6) % 4 === 0) dot(ctx, laid.x - 2, laid.y - 2, "W");
          }
        },
        drawFront(ctx) {
          if (phase === "leap" && flightT >= 0) {
            const u = clamp(flightT / FLIGHT, 0, 1);
            const m = mouth(hero);
            const x = rx() + (m.x - rx()) * u, yEnd = m.y - 2;
            const y = RY + (yEnd - RY) * u * u - 20 * 4 * u * (1 - u);
            // a fish leaping: it turns head-down as it falls
            draw(ctx, FISH, x - 4, y - 2, { flip: u > 0.5 });
            if (u < 0.25) for (let i = 0; i < 3; i++) dot(ctx, x - 5 + i * 5, RY + 1 + (i % 2), "W");
          }
          if (carry) {
            const m = mouth(hero);
            draw(ctx, FISH, m.x - (hero.facing > 0 ? 7 : 2), m.y - 2, { flip: hero.facing > 0 });
          }
        },
        next() {
          if (!pn() || phase !== "idle") return null;
          return [rx(), RY];
        },
      };
    },
  };
})(window.HB);
