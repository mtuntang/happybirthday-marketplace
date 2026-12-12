/* ==========================================================================
   MOMENT: birthday + snowy-night + pup   SNOW CAKE
   Tap the snow: the pup trots over and packs it. Three pats build a three-tier
   snow cake with icicle candles; then the pup sneezes and the icicles fly out
   and stick upright in the drift around it. Nothing shows until the first tap.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PAT = [{ noise: true, freq: 500, dur: 0.1, vol: 0.12, q: 0.7 }, { freq: 196, dur: 0.1, type: "triangle", vol: 0.08 }];
  const SNEEZE = [{ freq: 900, dur: 0.12, type: "square", vol: 0.08, slide: 500 }, { noise: true, freq: 2400, dur: 0.25, vol: 0.25, q: 0.4, at: 0.12 }];
  const TA_DA = [523, 659, 784, 1047, 1319].map((freq, i) => ({ freq, dur: 0.11, type: "square", vol: 0.08, at: i * 0.08 }));
  const TIERS = [{ w: 19, h: 6 }, { w: 13, h: 6 }, { w: 7, h: 5 }];
  const ICICLE = ["Y", "C", "C", "S"];

  HB.packs.moments["birthday/snowy-night/pup"] = {
    id: "snow-cake",
    hint: "Psst... the snow packs into something sweet",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, dot, REDUCED } = env;
      let pending = null, cake = null, tiers = 0, t = 0, found = false, phase = "build"; // build -> candles -> sneeze -> done
      const sticks = [];                    // icicles stuck in the snow, { x, h }
      const flying = [];                    // icicles in the air

      const center = () => hero.x + hero.width / 2;
      const free = (x) => x > 18 && x < env.table.x - 44;

      function pack() {
        tiers++;
        hero.busy(1.2);
        hero.say(tiers === 3 ? "PAT PAT!" : "PAT!", 0.8);
        sfx.play(PAT);
        const y = FEET - 1 - TIERS.slice(0, tiers - 1).reduce((s, q) => s + q.h, 0);
        burst(cake.x, y - 2, 16, { min: 10, max: 38, up: 22, colors: ["W", "C", "g", "u"] });
        env.floatText(["POOF!", "PACK!", "PLOP!"][tiers - 1], cake.x, y - 12, "C");
        if (!found) { found = true; env.momentFound(); }
        if (tiers === 3) { phase = "candles"; cake.t0 = t; cake.lit = true; }
      }

      function sneeze() {
        phase = "sneeze";
        hero.busy(2); hero.say("AH... AH...", 0.9);
        setTimeout(() => {
          sfx.play(SNEEZE); sfx.play(TA_DA);
          hero.say("ACHOO!", 1.2); hero.jump();
          banner("SNOW CAKE!", "C", 2.6, true);
          const top = FEET - 1 - TIERS.reduce((s, q) => s + q.h, 0);
          for (let i = 0; i < 5; i++) flying.push({ x: cake.x - 6 + i * 3, y: top, vx: -34 + i * 17 + (i % 2) * 4, vy: -60 - (i % 3) * 14, k: i });
          burst(cake.x, top, 30, { min: 25, max: 70, up: 40 });
          burst(center(), FEET - 12, 18, { min: 15, max: 45, up: 20, colors: ["W", "C", "g"] });
          cake.wob = 1; cake.lit = false;
        }, REDUCED ? 100 : 900);
      }

      HB.packs.moments["birthday/snowy-night/pup"].peek = () => ({ phase, tiers, pend: pending ? Math.round(pending.x) : null, flying: flying.length, sticks: sticks.length });

      return {
        update(dt) {
          t += dt;
          if (pending) {
            pending.t += dt;
            hero.busy(1);
            if (pending.t > 5) pending = null;
            else if (Math.abs(center() - pending.x) < 6 && hero.state === "idle") {
              pending.settle += dt;
              if (pending.settle > 0.2) {
                const x = pending.x; pending = null;
                if (!cake) cake = { x: Math.round(x + hero.facing * 14 > env.table.x - 44 ? x - 14 : x + hero.facing * 14), t0: 0, wob: 0 };
                pack();
                if (tiers === 3) setTimeout(sneeze, REDUCED ? 100 : 1100);
              }
            }
          }
          for (let i = flying.length - 1; i >= 0; i--) {
            const f = flying[i];
            f.vy += 130 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
            if (f.vy > 0 && f.y >= FEET - 2) {
              f.x = env.clamp(Math.round(f.x), 6, env.table.x - 30);
              sticks.push({ x: f.x, h: 5 + (f.k % 2), k: f.k });
              burst(f.x, FEET - 2, 4, { min: 5, max: 20, up: 12, colors: ["W", "C"] });
              flying.splice(i, 1);
              if (!flying.length) phase = "done";
            }
          }
          if (cake && cake.wob > 0) cake.wob = Math.max(0, cake.wob - dt * 1.5);
        },

        drawMid(ctx) {
          for (const s of sticks) { // a stuck icicle: a flame-tipped blue spike
            for (let i = 0; i < s.h; i++) dot(ctx, s.x, FEET - 1 - i, i === s.h - 1 ? "Y" : i % 2 ? "C" : "S");
            dot(ctx, s.x, FEET - s.h - 1, "O");
          }
          if (!cake) return;
          let y = FEET - 1;
          const shake = !REDUCED && cake.wob > 0 && Math.floor(t * 30) % 2 ? 1 : 0;
          for (let k = 0; k < tiers; k++) {
            const q = TIERS[k], x0 = Math.round(cake.x - q.w / 2) + (k === 2 ? shake : 0);
            y -= q.h;
            for (let yy = 0; yy < q.h; yy++) for (let xx = 0; xx < q.w; xx++) {
              const edge = xx === 0 || xx === q.w - 1 || yy === q.h - 1 || yy === 0;
              let c = edge ? "K" : yy === 1 ? "p" : (yy === 2 && xx % 3 === 1 ? "m" : (xx < 3 ? "W" : yy >= q.h - 2 ? "g" : "W"));
              if (yy === 1 && !edge && xx % 4 === 2) c = "m";
              dot(ctx, x0 + xx, y + yy, c);
            }
          }
          if (tiers === 3 && cake.lit) { // icicle candles with a little flame each
            const top = FEET - 1 - TIERS.reduce((s, q) => s + q.h, 0);
            for (let i = 0; i < 5; i++) {
              const x = cake.x - 6 + i * 3;
              dot(ctx, x, top - 1, ICICLE[i % 4]); dot(ctx, x, top - 2, "C"); dot(ctx, x, top - 3, "S");
              dot(ctx, x, top - 4, !REDUCED && Math.floor(t * 8 + i) % 2 ? "Y" : "O");
            }
          } else if (tiers === 3) {
            const top = FEET - 1 - TIERS.reduce((s, q) => s + q.h, 0);
            dot(ctx, cake.x, top - 1, "R"); dot(ctx, cake.x - 1, top - 1, "m"); dot(ctx, cake.x + 1, top - 1, "m");
          }
        },

        drawFront(ctx) {
          for (const f of flying) {
            dot(ctx, f.x, f.y, "Y"); dot(ctx, f.x, f.y + 1, "C"); dot(ctx, f.x, f.y + 2, "S");
          }
        },

        click(x, y) {
          if (phase !== "build" || tiers >= 3 || y < GROUND + 2 || !free(x)) return false;
          if (!pending) pending = { x, t: 0, settle: 0 };
          else { pending.x = x; pending.t = 0; }
          return false; // the pup still trots over
        },

        next() {
          if (phase !== "build") return null;
          return [Math.round(env.LW * 0.3), GROUND + 12];
        },
      };
    },
  };
})(window.HB);
