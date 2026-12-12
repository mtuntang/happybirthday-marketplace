/* ==========================================================================
   MOMENT: birthday + beach-sunset + cat   PARTY CRAB
   After the first tap a crab in a party hat sidles along the sand. Tap it: the
   cat stalks over and pounces, the crab pinches its tail, the cat leaps, and
   the crab leaves a shell as a gift before it scuttles into the surf.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const CRAB = [
    ".....Y.....",
    "....KpK....",
    "...KpmpK...",
    "KK.KKKKK.KK",
    "KRRRKRKRRRK",
    ".KRRRRRRRK.",
    "..KRRRRRK..",
    ".K.K.K.K.K.",
  ];
  const CRAB2 = CRAB.slice(0, 7).concat(["K.K.K.K.K.K"]);
  const SHELL = ["..KKK..", ".KpWpK.", "KpWmWpK", "KmpWpmK", ".KKKKK."];
  const CLICK = [{ freq: 1600, dur: 0.04, type: "square", vol: 0.05 }, { freq: 1600, dur: 0.04, type: "square", vol: 0.05, at: 0.07 }];
  const SNAP = [{ freq: 2200, dur: 0.05, type: "square", vol: 0.1, slide: -1400 }, { noise: true, freq: 3000, dur: 0.06, vol: 0.2, q: 0.8 }];
  const YEOW = [{ freq: 1000, dur: 0.25, type: "sawtooth", vol: 0.07, slide: 700 }];
  const GIFT = [784, 988, 1175, 1568].map((freq, i) => ({ freq, dur: 0.1, type: "triangle", vol: 0.1, at: i * 0.08 }));

  HB.packs.moments["birthday/beach-sunset/cat"] = {
    id: "party-crab",
    hint: "Psst... something small and festive is scuttling by",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, draw, dot, REDUCED } = env;
      let phase = "wait", spawnT = -1, crab = null, t = 0, found = false, pounceT = 0, gone = 0;
      // wait -> sidle -> stalk -> pounce -> pinch -> leave -> wait

      const center = () => hero.x + hero.width / 2;
      const rightEdge = () => env.table.x - 46;

      function spawn() {
        crab = { x: rightEdge(), y: FEET + 4, dir: -1, v: 15 };
        phase = "sidle";
        sfx.play(CLICK);
      }
      env.on("tap", () => { if (phase === "wait" && spawnT < 0) spawnT = REDUCED ? 0.3 : 1.2; });
      env.on("idle", () => { if (phase === "wait" && spawnT < 0) spawnT = 0.3; });

      function pinch() {
        phase = "pinch";
        sfx.play(SNAP); sfx.play(YEOW);
        env.floatText("SNAP!", crab.x + 5, FEET - 8, "R");
        hero.busy(2.2); hero.say("YEOW!!", 1.2); hero.jump();
        burst(center(), FEET - 6, 14, { min: 15, max: 45, up: 30, colors: ["R", "O", "W"] });
        if (!found) { found = true; env.momentFound(); }
        setTimeout(() => {
          hero.jump();
          banner("PARTY CRAB!", "p", 2.6, true);
          sfx.play(GIFT);
          env.ground.drop({ sprite: SHELL, x: crab.x + 2, y: FEET - 8, vx: crab.dir * -10, vy: -55, kind: "item" });
          burst(crab.x + 5, FEET - 4, 24, { min: 20, max: 60, up: 35 });
          env.hearts(crab.x + 5, FEET - 10, 3);
          phase = "leave"; gone = 0;
        }, REDUCED ? 150 : 900);
      }

      HB.packs.moments["birthday/beach-sunset/cat"].peek = () => ({ phase, crab: crab && [Math.round(crab.x), crab.dir], hero: Math.round(center()) });

      return {
        update(dt) {
          t += dt;
          if (spawnT >= 0 && phase === "wait") { spawnT -= dt; if (spawnT < 0) { spawnT = -1; spawn(); } }
          if (!crab) return;
          if (phase === "sidle") {
            crab.x += crab.dir * crab.v * dt;
            if (crab.x < 14) { // it wanders off without a fuss and tries again later
              crab = null; phase = "wait"; spawnT = 14;
            }
          } else if (phase === "stalk") {
            hero.busy(3);
            const dx = crab.x + 5 - center();
            if (Math.abs(dx) > 20) { hero.face(dx); hero.walkTo(crab.x + 5 - hero.width / 2 - Math.sign(dx) * 16, false); }
            else if (hero.state === "idle" || hero.state === "walk") {
              hero.face(dx); phase = "pounce"; pounceT = 0; hero.say("...", 0.7);
            }
          } else if (phase === "pounce") {
            hero.busy(2); pounceT += dt;
            if (pounceT > (REDUCED ? 0.2 : 0.8)) { hero.jump(); setTimeout(pinch, REDUCED ? 100 : 380); phase = "airborne"; }
          } else if (phase === "leave") {
            gone += dt;
            if (gone > 0.8) { crab.x += crab.dir * 34 * dt; crab.y += 0.4; }
            if (crab.x < -14 || gone > 6) { crab = null; phase = "wait"; spawnT = 16; }
          }
        },

        drawFront(ctx) {
          if (!crab) return;
          const f = REDUCED ? 0 : Math.floor(t * 8) % 2;
          const claw = phase === "pounce" || phase === "airborne" || phase === "pinch";
          draw(ctx, f ? CRAB2 : CRAB, Math.round(crab.x), Math.round(crab.y) - 8 + (claw ? -(Math.floor(t * 14) % 2) : 0));
          if (phase === "sidle" && Math.floor(t * 2) % 5 === 0) { dot(ctx, crab.x + 5, crab.y - 11, "Y"); }
        },

        click(x, y) {
          if (phase !== "sidle" || !crab) return false;
          if (!env.inBox(x, y, crab.x - 4, crab.y - 12, 19, 18)) return false;
          phase = "stalk";
          sfx.play(CLICK);
          hero.say("...", 1);
          return true;
        },

        next() {
          if (phase === "sidle" && crab) return [Math.round(crab.x + 5), Math.round(crab.y - 3)];
          if (phase === "wait") return [Math.round(env.LW * 0.3), GROUND + 10];
          return null;
        },
      };
    },
  };
})(window.HB);
