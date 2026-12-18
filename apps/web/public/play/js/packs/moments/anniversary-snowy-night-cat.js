/* ==========================================================================
   MOMENT: anniversary + snowy-night + cat   FOGGED WINDOW
   A small cottage wall with a lit window stands in the snow. Tap the glass and the two cats
   settle under the sill and huff at it; each tap fogs it a little more. When it is white, a
   paw draws a heart in the fog and the warm light shows through.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  const MOUTH_R = 15, MOUTH_L = 8, MOUTH_Y = 9;
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const PAW = [".W.W.", "WWWWW", ".WWW.", ".WWW."]; // 5 x 4, the pad the paw leaves on the glass

  // the window, from the wall's top-left
  const GX = 10, GY = 8, GW = 22, GH = 18; // the glass
  const WALL_W = 42, WALL_Y = 62, WALL_B = 104;

  HB.packs.moments["anniversary/snowy-night/cat"] = {
    id: "fogged-window",
    hint: "Psst... tap the glowing window",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      const wx = () => cx() - WALL_W / 2;
      const gx = () => wx() + GX, gy = () => WALL_Y + GY;
      let t = 0, level = 0, fog = 0, phase = "idle", resend = 0, wipeT = -1, glow = 0;

      const heroSpot = () => cx() - 26, partSpot = () => cx() + 2;
      const near = (a, x) => Math.abs(a.x - x) < 2.5;
      const mouth = (a) => ({ x: a.x + (a.facing > 0 ? MOUTH_R : MOUTH_L), y: a.y + MOUTH_Y });

      // is the glass pixel (x, y), in glass coordinates, inside the heart that gets wiped?
      const HEART_TOP = 1, HEART_BOT = 17;
      const inHeart = (x, y) => {
        const u = (x - GW / 2 + 0.5) / 8.6, v = -(y - 9) / 8 + 0.12;
        return Math.pow(u * u + v * v - 1, 3) - u * u * v * v * v <= 0;
      };

      function huff() {
        const p = pn();
        [hero, p].forEach((a, i) => {
          const m = mouth(a);
          for (let k = 0; k < 9; k++) {
            env.particles.push({ kind: "pix", x: m.x + env.rand(-1, 1), y: m.y + env.rand(-2, 1), vx: (cx() - m.x) * env.rand(0.08, 0.3) + env.rand(-4, 4), vy: env.rand(-34, -14), g: -4, drag: 1.1, life: 1.0, max: 1.0, color: k % 3 ? "W" : "g" });
          }
        });
        sfx.play([{ noise: true, freq: 700, dur: 0.5, vol: 0.05, q: 0.5 }]);
      }

      return {
        click(x, y) {
          const p = pn();
          if (!p || phase === "wipe" || phase === "done") return false;
          if (!inBox(x, y, gx(), gy(), GW, GH)) return false;
          env.momentFound();
          if (phase === "idle") { phase = "go"; hero.busy(40); p.busy(40); hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false); }
          if (level < 3) { level++; plink(sfx, BOX[level], 0, 0.07); if (phase !== "go") huff(); }
          return true;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          const target = level / 3;
          fog += clamp(target - fog, -dt * 0.25, dt * 0.25);
          if (phase === "done") glow = Math.min(1, glow + dt * 0.5);
          const p = pn();
          if (!p || phase === "idle" || phase === "done") return;
          hero.busy(2); p.busy(2);
          const there = near(hero, heroSpot()) && near(p, partSpot());
          if (!there && hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroSpot(), false); p.walkTo(partSpot(), false); }
          if (there && hero.state !== "jump") { hero.face(1); p.face(-1); }
          if (phase === "go" && there) {
            phase = "huff"; resend = 0;
            for (let i = 0; i < level; i++) after(0.2 + i * 0.5, huff);
          }
          if (phase === "huff" && level >= 3 && fog > 0.97) {
            phase = "wipe"; wipeT = 0;
            hero.jump();
            after(0.1, () => p.jump());
            plink(sfx, BOX[2], 0.2, 0.08);
          }
          if (phase === "wipe") {
            wipeT += dt;
            if (wipeT > (REDUCED ? 0.2 : 3.2)) {
              phase = "done";
              plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.16); plink(sfx, BOX[4], 0.32); plink(sfx, BOX[5], 0.48);
              hearts(cx(), WALL_Y + 14, 4);
              banner("WARM TOGETHER", "p", 2.6);
              hero.say("♥", 2.4); p.say("♥", 2.4);
              after(7, () => { hero.busy(0); p.busy(0); });
            }
          }
        },
        drawMid(ctx) {
          const X = wx();
          // snow-capped roof: a trapezoid of snow over lilac shingles
          for (let y = 0; y < 7; y++) {
            const cut = Math.floor((6 - y) * 1.1), x0 = -3 + cut, x1 = WALL_W + 2 - cut;
            for (let x = x0; x <= x1; x++) dot(ctx, X + x, WALL_Y - 7 + y, y === 0 || x === x0 || x === x1 ? "K" : y < 3 ? "W" : y < 6 ? "D" : "P");
          }
          for (let y = WALL_Y; y < WALL_B; y++) for (let x = 0; x < WALL_W; x++) {
            const edge = x === 0 || x === WALL_W - 1;
            dot(ctx, X + x, y, edge ? "K" : x > WALL_W - 5 ? "P" : (y - WALL_Y) % 5 === 0 ? "P" : "D");
          }
          for (let x = 0; x < WALL_W; x++) { dot(ctx, X + x, WALL_B, "K"); dot(ctx, X + x, WALL_B - 1, x % 5 < 3 ? "W" : "g"); }
          // window frame, sill
          const g0 = gx(), g1 = gy();
          for (let y = -2; y < GH + 2; y++) for (let x = -2; x < GW + 2; x++) {
            const out = x < -1 || y < -1 || x > GW || y > GH;
            dot(ctx, g0 + x, g1 + y, out ? "K" : x < 0 || y < 0 || x >= GW || y >= GH ? "W" : "O");
          }
          // the warm room behind the glass: a gradient, a lamp, a plant
          for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) dot(ctx, g0 + x, g1 + y, y < 4 ? "Y" : y < 12 ? (Math.floor((x + y) / 3) % 2 ? "Y" : "W") : "O");
          for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) dot(ctx, g0 + 15 + x, g1 + 9 + y, "R");
          for (let x = 0; x < 5; x++) dot(ctx, g0 + 14 + x, g1 + 8, "m");
          dot(ctx, g0 + 16, g1 + 14, "K"); dot(ctx, g0 + 16, g1 + 15, "K"); dot(ctx, g0 + 5, g1 + 14, "T"); dot(ctx, g0 + 4, g1 + 13, "T"); dot(ctx, g0 + 6, g1 + 13, "T");
          // the fog: a dithered milk over the glass; a wiped heart stays clear
          const reveal = phase === "wipe" ? clamp(wipeT / 3, 0, 1) : phase === "done" ? 1 : 0;
          if (fog > 0.02) {
            const dens = Math.round(fog * 16);
            for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
              // the paw wipes the heart from its tip upward
              if (reveal > 0 && inHeart(x, y) && (HEART_BOT - y) / (HEART_BOT - HEART_TOP) <= reveal * 1.05) continue;
              if (BAYER[(g1 + y) & 3][(g0 + x) & 3] < dens) dot(ctx, g0 + x, g1 + y, fog > 0.8 ? ((x + y) % 7 === 0 ? "g" : "W") : (x + y) % 5 === 0 ? "g" : "C");
            }
          }
          // muntins and the sill over everything
          for (let y = 0; y < GH; y++) dot(ctx, g0 + Math.floor(GW / 2), g1 + y, "W");
          for (let x = 0; x < GW; x++) dot(ctx, g0 + x, g1 + Math.floor(GH / 2), "W");
          for (let x = -3; x < GW + 3; x++) { dot(ctx, g0 + x, g1 + GH + 2, "W"); dot(ctx, g0 + x, g1 + GH + 3, "g"); dot(ctx, g0 + x, g1 + GH + 4, "K"); }
          // a warm halo on the snow below once the heart is done
          if (glow > 0) for (let i = 0; i < 40; i++) { const hx = g0 + 2 + ((i * 7) % (GW - 4)); if (!REDUCED || i < 20) dot(ctx, hx, WALL_B + 1 + (i % 3), Math.floor(t * 2 + i) % 5 ? "Y" : "O"); }
          // the glint that asks to be tapped
          if (phase === "idle") {
            const f = REDUCED ? 0.1 : (t % 2.8);
            if (f < 0.5) { dot(ctx, g0 + 18, g1 + 3, f < 0.25 ? "W" : "Y"); if (f > 0.1 && f < 0.4) { dot(ctx, g0 + 17, g1 + 3, "W"); dot(ctx, g0 + 19, g1 + 3, "W"); dot(ctx, g0 + 18, g1 + 2, "W"); dot(ctx, g0 + 18, g1 + 4, "W"); } }
          }
        },
        drawFront(ctx) {
          if (phase === "wipe") {
            // the paw working the glass: it zig-zags up through the heart as it clears
            const k = clamp(wipeT / 3, 0, 1);
            const y = GH - 2 - k * (GH - 4), x = GW / 2 + Math.sin(k * 14) * 6;
            draw(ctx, PAW, gx() + Math.round(x) - 2, gy() + Math.round(y) - 2);
          }
        },
        next() {
          if (!pn() || phase === "wipe" || phase === "done" || level >= 3) return null;
          return [gx() + GW / 2, gy() + GH / 2];
        },
      };
    },
  };
})(window.HB);
