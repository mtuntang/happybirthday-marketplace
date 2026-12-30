window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const MUG = [
    "KKKKKKKKKKKKKKK....",
    "KcccccccccccccK....",
    "KEEEEEEEEEEEEAK....",
    "KEEEWWEEWWEEEAKKK..",
    "KEEWWWWWWWWEEAKEEK.",
    "KEEWWWWWWWWEEAKKEEK",
    "KEEEWWWWWWEEEAK.KEK",
    "KEEEEWWWWEEEEAKKEEK",
    "KEEEEEWWEEEEAAKEEK.",
    "KEEEEEEEEEEEAAKKK..",
    ".KEEEEEEEEEAAK.....",
    "..KKKKKKKKKKK......",
  ];
  const MALLOW = [".KKKKK.", "KWWWWWK", "KWKWKWK", "KpWKWpK", "KWWWWgK", "KWWWggK"];
  const BLISS = [".KKKKK.", "KWWWWWK", "KKKWKKK", "KpWWWpK", "KWWWWgK", "KWWWggK"];
  const STEAM_HEART = [
    "..WW...WW..",
    ".WWWW.WWWW.",
    "WWWWWWWWWWg",
    "WWWWWWWWWWg",
    ".WWWWWWWWg.",
    "..WWWWWWg..",
    "...WWWWg...",
    "....WWg....",
    ".....g.....",
  ];
  const FOAM = ["..KKK..", ".KWWWK.", "KWWWWWK", "KWWWWgK", ".KKKKK."];
  const LOUNGE = [330, 392, 494, 587, 494, 392, 349, 440, 523, 659, 523, 440, 392, 494, 587, 784];

  HB.packs.moments["valentines/snowy-night/cat"] = {
    id: "cocoa-for-two",
    hint: "Psst... someone is already in the cocoa",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const MX = 52, TOP = FEET - 10;
      let phase = "ready", close = 0, melt = 0, melting = false, foam = false, bliss = false;

      function soak() {
        phase = "wait";
        tune(LOUNGE, { gap: 0.3, vol: 0.08, dur: 0.3 });
        hero.say("MEOW?", 1.2);
        after(1.4, () => { floatText("DO YOU MIND?", MX, TOP - 20, "W"); sfx.play([{ freq: 900, dur: 0.07, type: "square", vol: 0.05 }, { freq: 760, dur: 0.1, type: "square", vol: 0.05, at: 0.1 }]); });
        after(3, () => { pn().say("SORRY!", 1.1); });
        after(4.4, () => { bliss = true; close = 0.01; floatText("AHHH...", MX, TOP - 20, "p"); });
        after(6, () => { melting = true; hearts(MX, TOP - 6, 3); sfx.play([{ freq: 700, dur: 0.8, type: "sine", vol: 0.09, slide: -420 }]); });
        after(7.8, () => { hero.say("SLURP", 0.9); pn().say("SLURP", 0.9); sfx.play([{ noise: true, freq: 1500, dur: 0.25, vol: 0.1, q: 2 }, { noise: true, freq: 1700, dur: 0.25, vol: 0.1, q: 2, at: 0.35 }]); });
        after(8.9, () => { foam = true; pn().say("YOUR NOSE!", 1.3); });
        after(10.4, () => { hero.say("YOURS TOO! ♥", 1.6); hearts(MX, FEET - 24, 6); tune([523, 659, 784, 1047], { gap: 0.12 }); });
        after(11.4, () => banner("COCOA FOR TWO!", "p", 2.6));
        after(14, () => { foam = false; bliss = false; melting = false; melt = 0; close = 0; release(); phase = "ready"; });
      }

      function drawMug(ctx) {
        const bob = REDUCED ? 0 : Math.floor(env.beat(1.5, 2)) % 2, sink = Math.round(melt * 7);
        for (const side of [-1, 1]) {
          const x = MX - 3 + side * Math.round(4 - Math.min(1, close)), y = TOP - 5 + sink + (side > 0 ? bob : 1 - bob);
          draw(ctx, (bliss ? BLISS : MALLOW).slice(0, Math.max(0, TOP + 2 - y)), x, y);
        }
        draw(ctx, MUG, MX - 7, TOP, { swaps: { c: melt > 0.7 ? "W" : "sn-cocoa" } });
        if (melting) {
          ctx.save(); ctx.globalAlpha = melt;
          draw(ctx, STEAM_HEART, MX - 5 + (REDUCED ? 0 : Math.round(Math.sin(env.beat(1.5, env.TAU)))), TOP - 10 - Math.round(melt * 26));
          ctx.restore();
          return;
        }
        for (let k = 0; k < 3; k++) {
          const u = REDUCED ? 0.5 : (env.beat(0.4, 1) + k / 3) % 1, x = MX - 5 + k * 5 + Math.round(Math.sin(u * 7 + k) * 1.4), y = TOP - 6 - Math.round(u * 13);
          if (u < 0.85) { dot(ctx, x, y, "W"); dot(ctx, x, y - 1, "g"); dot(ctx, x + 1, y - 2, "g"); }
        }
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, MX - 9, TOP - 8, 21, 21)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 1175, dur: 0.12, type: "triangle", vol: 0.1 }, { freq: 1568, dur: 0.2, type: "triangle", vol: 0.08, at: 0.1 }]);
          seat(MX - 29, MX + 10);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) soak();
          if (close) close = Math.min(1, close + dt * 2);
          if (melting) melt = REDUCED ? 1 : Math.min(1, melt + dt * 0.8);
        },
        drawMid(ctx) { if (phase === "ready") { drawMug(ctx); glint(ctx, MX + 12, TOP - 6); } },
        drawFront(ctx) {
          if (phase !== "ready") drawMug(ctx);
          if (foam) for (const pet of [hero, pn()]) if (pet) draw(ctx, FOAM, pet.x + (pet.facing > 0 ? 11 : 6), pet.y + 6);
        },
        next() { return phase === "ready" && pn() ? [MX, TOP + 5] : null; },
      };
    },
  };
})(window.HB);
