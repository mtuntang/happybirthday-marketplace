/* ==========================================================================
   MOMENT: birthday + snowy-night + cat   PRESENT SLED
   Open a present, and once the cat has hopped out of the box the lid turns into a sled on the snow. Tap the sled: the
   cat hops on and races it across the snow into a big drift, pops out wearing
   a snow hat. Nothing is drawn until a present opens (or the 60 s hint).
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  /* a present lid on runners: 11 x 8 */
  const SLED = [
    "..KK...KK..",
    ".KrrK.KrrK.",
    "..KKKrKKK..",
    "KKKKKKKKKKK",
    "KcbbbrbbbaK",
    "KKKKKKKKKKK",
    "KDDDDDDDDDK",
    ".KKKKKKKKKK",
  ];
  const HAT = [
    "..WWWW..",
    ".WWCWWW.",
    "WWWWWgWW",
    "gWgWWWgg",
  ];
  const WHOOSH = [{ noise: true, freq: 900, dur: 0.5, vol: 0.12, q: 0.4 }, { freq: 330, dur: 0.4, type: "triangle", vol: 0.06, slide: 300 }];
  const THUMP = [{ noise: true, freq: 260, dur: 0.22, vol: 0.28, q: 0.6 }, { freq: 110, dur: 0.18, type: "triangle", vol: 0.14, slide: -50 }];
  const TADA = [659, 784, 988, 1319].map((freq, i) => ({ freq, dur: 0.1, type: "triangle", vol: 0.1, at: i * 0.07 }));

  HB.packs.moments["birthday/snowy-night/cat"] = {
    id: "present-sled",
    hint: "Psst... an open present makes a fine sled",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, draw, dot, REDUCED } = env;
      const SW0 = { a: "m", b: "p", c: "W", r: "Y" };
      let phase = "wait", sled = null, sw = SW0, t = 0, hatT = 0, found = false, drift = 0, settle = 0, rideT = 0;
      // phase: wait -> sled -> mount -> ride -> crash -> done

      const center = () => hero.x + hero.width / 2;
      const driftX = () => 4;
      function spawn(x, swaps) {
        if (phase !== "wait") return;
        sled = { x: Math.round(env.clamp(env.table.x - 66, 30, env.LW - 40)) }; // left of the presents, clear of them
        if (swaps) sw = swaps;
        phase = "sled";
        sfx.play([{ freq: 784, dur: 0.07, type: "triangle", vol: 0.08 }, { freq: 1175, dur: 0.1, type: "triangle", vol: 0.08, at: 0.07 }]);
        burst(sled.x + 5, FEET - 6, 8, { min: 10, max: 30, up: 15, colors: ["W", "C", "Y"] });
      }
      env.on("giftOpen", (e) => setTimeout(() => spawn(e.x, e.gift && e.gift.sw), 8500)); // after the cat has hopped out of the box
      env.on("idle", () => spawn(env.table.x - 20, null));

      function crash() {
        phase = "crash";
        sfx.play(THUMP); sfx.play(TADA);
        burst(center(), FEET - 6, 40, { min: 20, max: 75, up: 40, colors: ["W", "C", "g", "u"] });
        banner("PRESENT SLED!", "p", 2.6, true);
        hero.busy(2.5); hero.face(1);
        hero.say("MROW!", 1.5);
        drift = 1;
        hatT = 14;
        setTimeout(() => { hero.jump(); burst(center(), FEET - 10, 14, { min: 10, max: 35, up: 30, colors: ["W", "C"] }); phase = "done"; }, REDUCED ? 100 : 700);
        if (!found) { found = true; env.momentFound(); }
      }

      HB.packs.moments["birthday/snowy-night/cat"].peek = () => ({ phase, sled: sled && sled.x, hat: +hatT.toFixed(1), x: Math.round(hero.x) });

      return {
        update(dt) {
          t += dt;
          if (hatT > 0) hatT -= dt;
          if (phase === "mount") {
            hero.busy(3);
            const dx = sled.x + 5 - center();
            if (Math.abs(dx) > 7) { hero.face(dx); hero.walkTo(sled.x + 5 - hero.width / 2, true); settle = 0; }
            else if (hero.state === "idle") {
              settle += dt;
              if (settle > 0.15) { phase = "ride"; rideT = 0; hero.face(-1); sfx.play(WHOOSH); hero.say("WHEE!", 1); }
            }
            if (phase === "mount" && (rideT += dt) > 6) { phase = "sled"; rideT = 0; }
          } else if (phase === "ride") {
            hero.busy(2);
            rideT += dt;
            hero.face(-1);
            hero.walkTo(driftX() + 12, true);
            if (!REDUCED && Math.floor(rideT * 18) % 2 === 0) env.particles.push({ kind: "pix", x: center() + 8, y: FEET - 1, vx: 20, vy: -14, g: 40, drag: 1, life: 0.4, max: 0.4, color: "W" });
            sled.x = Math.round(center() - 5);
            if (center() < driftX() + 24 || rideT > 5) crash();
          }
        },

        drawMid(ctx) {
          // the drift at the far left: it is the landing, so it shows once there is a sled
          if (phase !== "wait") {
            const dx = driftX(), grow = drift ? 2 : 0;
            for (let x = 0; x < 34; x++) {
              const h = Math.round(Math.max(0, 11 + grow - Math.abs(x - 12) * 0.62) + (x % 5 === 0 ? 1 : 0));
              for (let y = 0; y < h; y++) dot(ctx, dx + x - 4, FEET - y, y === h - 1 ? "W" : y > h - 3 ? "C" : y % 4 === 0 ? "v" : "u");
            }
          }
          if (!sled) return;
          if (phase === "ride" || phase === "crash" || phase === "done") return;
          const bob = REDUCED || phase !== "sled" ? 0 : Math.round(Math.sin(t * 3 + 1));
          const y = FEET - 6 + bob;
          draw(ctx, SLED, sled.x, y + 1, { swaps: sw });
          if (phase === "sled") {
            const a = Math.floor(t * 3) % 2;
            dot(ctx, sled.x + 5, y - 3 - a, "Y"); dot(ctx, sled.x + 5, y - 5 - a, "Y"); dot(ctx, sled.x + 4, y - 4 - a, "W"); dot(ctx, sled.x + 6, y - 4 - a, "W");
          }
        },

        drawFront(ctx) {
          if (sled && (phase === "ride" || phase === "crash" || phase === "done")) draw(ctx, SLED, sled.x, FEET - 3, { swaps: sw });
          if (drift && phase === "crash") { // the cat is half-buried for a beat
            for (let x = 0; x < 16; x++) for (let y = 0; y < 4 - Math.abs(x - 8) * 0.3; y++) dot(ctx, center() - 8 + x, FEET - y, y === 0 ? "W" : "C");
          }
          if (hatT > 0) draw(ctx, HAT, hero.headX - 4, hero.y - 6);
        },

        click(x, y) {
          if (phase !== "sled" || !sled) return false;
          if (!env.inBox(x, y, sled.x - 3, FEET - 13, 17, 20)) return false;
          if (hero.state === "sleep") return false; // this tap wakes the cat; the next one starts the ride
          phase = "mount"; rideT = 0; settle = 0;
          hero.say("!", 0.6);
          return true;
        },

        next() {
          if (phase === "sled" && sled) return [sled.x + 5, FEET - 3];
          if (phase === "wait") return HB.game && HB.game.next ? HB.game.next("gifts") : null;
          return null;
        },
      };
    },
  };
})(window.HB);
