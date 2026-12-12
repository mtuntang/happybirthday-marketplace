/* ==========================================================================
   MOMENT: birthday + meadow + cat   BALLOON RIDE
   After the first tap a low pink balloon drifts over the grass. Tap it: the cat
   stalks over, pounces, and floats up a few px clinging to it, then the balloon
   pops and the cat drops into a flower bed in a burst of petals.
   Nothing is drawn or started until the player taps.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const FLOWER = [".a.a.", "aaYaa", ".aaa.", "..T..", ".LT..", "..T.."];
  const PETALS = ["p", "Y", "W", "m", "O", "S"];
  const POP = [{ freq: 1500, dur: 0.05, slide: -900, vol: 0.2, type: "triangle" }, { noise: true, freq: 1800, dur: 0.1, vol: 0.3, q: 0.7 }];
  const WHEE = [523, 659, 784, 988].map((freq, i) => ({ freq, dur: 0.1, type: "triangle", vol: 0.12, at: i * 0.07 }));
  const THUD = [{ noise: true, freq: 300, dur: 0.12, vol: 0.2, q: 0.6 }];

  HB.packs.moments["birthday/meadow/cat"] = {
    id: "balloon-ride",
    hint: "Psst... a low balloon is begging to be pounced",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, floatText, banner, draw, dot, REDUCED } = env;
      const SW = { a: "m", b: "p", c: "W" };
      const beds = [];                  // { x, flowers: [{ dx, dy, color, born }] }
      let phase = "wait", spawnT = -1, bal = null, rideT = 0, found = false, t = 0;
      // phase: wait -> float -> stalk -> ride -> done

      const center = () => hero.x + hero.width / 2;
      const balX = () => bal.x + (REDUCED ? 0 : Math.sin(t * 1.3) * 3);
      const balY = () => bal.y + (REDUCED ? 0 : Math.sin(t * 2 + 1) * 1.5);

      function spawn() {
        const x = env.clamp(Math.round(env.LW * 0.46 + (Math.random() - 0.5) * 30), 30, env.table.x - 40);
        bal = { x, y: GROUND - 34 };
        phase = "float";
        sfx.play([{ freq: 880, dur: 0.08, type: "triangle", vol: 0.1 }, { freq: 1175, dur: 0.1, type: "triangle", vol: 0.1, at: 0.08 }]);
      }
      env.on("tap", () => { if (phase === "wait" && spawnT < 0) spawnT = REDUCED ? 0.3 : 1.6; });
      env.on("idle", () => { if (phase === "wait" && spawnT < 0) spawnT = 0.5; });

      function plant(cx) {
        const flowers = [];
        for (let i = 0; i < 7; i++) flowers.push({ dx: -15 + i * 5 + Math.round(Math.random() * 2), dy: Math.round(Math.random() * 3), color: PETALS[i % PETALS.length], born: t + i * 0.05 });
        beds.push({ x: cx, flowers });
        if (beds.length > 3) beds.shift();
      }

      function finish() {
        phase = "done";
        sfx.play(POP); sfx.play(THUD);
        const x = balX(), y = balY();
        burst(x + 4, y + 4, 14, { min: 15, max: 45, colors: ["p", "m", "W"] });
        const cx = center();
        burst(cx, FEET - 6, 34, { min: 18, max: 60, up: 35, colors: ["p", "Y", "W", "m", "O", "S"] });
        plant(cx);
        sfx.play(WHEE);
        banner("BALLOON RIDE!", "p", 2.4, true);
        hero.say("WHEEE!", 1.4);
        bal = null;
        hero.busy(1.5);
        setTimeout(() => { phase = "wait"; spawnT = 12; }, 1500); // another balloon later
      }

      HB.packs.moments["birthday/meadow/cat"].peek = () => ({ phase, beds: beds.length, rideT: +rideT.toFixed(2) });

      return {
        update(dt) {
          t += dt;
          if (spawnT >= 0 && phase === "wait") { spawnT -= dt; if (spawnT < 0) { spawnT = -1; spawn(); } }
          if (phase === "stalk") {
            hero.busy(3);
            const dx = balX() + 4 - center();
            if (Math.abs(dx) > 16) { hero.face(dx); hero.walkTo(balX() + 4 - hero.width / 2 - Math.sign(dx) * 12, true); }
            else if (hero.state === "idle" || hero.state === "walk") {
              hero.face(dx); hero.jump();
              hero.say("!", 0.6);
              phase = "ride"; rideT = 0;
              if (!found) { found = true; env.momentFound(); }
            }
          } else if (phase === "ride") {
            hero.busy(2);
            rideT += dt;
            if (hero.state === "idle" && rideT < 1.3) hero.jump(); // chain the hops: it clings and floats
            if (rideT >= (REDUCED ? 0.4 : 1.45) && hero.state === "idle") finish();
            else if (rideT > 2.6) finish();
          }
        },

        drawMid(ctx) {
          for (const b of beds) for (const f of b.flowers) {
            const k = Math.min(1, Math.max(0, (t - f.born) / 0.4));
            if (k <= 0) continue;
            draw(ctx, FLOWER, b.x + f.dx - 2, FEET - 2 + f.dy - Math.round(5 * (REDUCED ? 1 : k)), { swaps: { a: f.color } });
          }
        },

        drawFront(ctx) {
          if (!bal) return;
          if (phase === "ride") {
            const hx = hero.headX, hy = hero.y - 2;
            const lift = REDUCED ? 6 : Math.min(rideT, 1.4) * 9;
            const bx = hx - 4, by = hy - 14 - lift;
            const n = Math.max(2, Math.round(hy - (by + 10)));
            for (let i = 0; i <= n; i++) dot(ctx, hx + (bx + 4 - hx) * (i / n), hy + (by + 10 - hy) * (i / n), "D");
            draw(ctx, HB.SPRITES.BALLOON, bx, by, { swaps: SW });
            return;
          }
          const x = balX(), y = balY();
          for (let i = 0; i < 12; i++) dot(ctx, x + 4 + Math.round(Math.sin(i * 0.6 + t * 2) * 1.2), y + 10 + i, "D");
          draw(ctx, HB.SPRITES.BALLOON, x, y, { swaps: SW });
          { // a glint so it reads against the other balloons
            const a = Math.floor(t * 4) % 3;
            dot(ctx, x - 3, y + 1 + a, "Y"); dot(ctx, x - 3, y + a, "W"); dot(ctx, x + 12, y + 5 - a, "Y"); dot(ctx, x + 12, y + 6 - a, "W");
          }
        },

        click(x, y) {
          if (phase !== "float" || !bal) return false;
          if (!env.inBox(x, y, balX() - 3, balY() - 3, 16, 26)) return false;
          phase = "stalk";
          sfx.alert && sfx.alert();
          hero.say("...", 1);
          return true;
        },

        next() {
          if (phase === "float" && bal) return [Math.round(balX() + 4), Math.round(balY() + 4)];
          if (phase === "wait") return [Math.round(env.LW * 0.3), GROUND + 10];
          return null;
        },
      };
    },
  };
})(window.HB);
