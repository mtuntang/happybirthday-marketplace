/* ==========================================================================
   MOMENT: birthday + beach-sunset + bunny   BURROW SURPRISE
   Tap the sand: the bunny hops over and tunnels in, and a sweet pops out of a
   fresh hole. Three sweets later a glowing hole opens under the table: tap it
   for the big surprise, a shower of sweets and a burst of confetti off the cake.
   (Hook reference: docs/architecture.md, "Combos".)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const CUPCAKE = ["..KKK..", ".KppmK.", "KpmppmK", "KKKKKKK", ".KOOOK.", ".KOROK.", "..KKK.."];
  const LOLLY = ["..KKK..", ".KmpmK.", "KpWmpmK", ".KpmpK.", "..KKK..", "...K...", "...K..."];
  const DONUT = [".KKKKK.", "KppWppK", "KpKKKpK", "KpKKKpK", "KmpppmK", ".KKKKK."];
  const SWEETS = [CUPCAKE, LOLLY, DONUT];
  const WHUMP = [{ noise: true, freq: 380, dur: 0.14, vol: 0.14, q: 0.6 }];
  const POP = [{ freq: 520, dur: 0.07, type: "triangle", vol: 0.1, slide: 600 }, { freq: 1040, dur: 0.09, type: "triangle", vol: 0.09, at: 0.07 }];
  const FANFARE = [523, 659, 784, 1047, 1319, 1047, 1568].map((freq, i) => ({ freq, dur: 0.12, type: "square", vol: 0.08, at: i * 0.08 }));

  HB.packs.moments["birthday/beach-sunset/bunny"] = {
    id: "burrow-surprise",
    hint: "Psst... tap the shore above the carrots for a sweet",
    create(env) {
      const { hero, GROUND, FEET, sfx, burst, banner, draw, dot, REDUCED } = env;
      const holes = [];                 // { x, t }
      let phase = "tap", pending = null, pops = 0, found = false, t = 0, fin = false;
      // tap -> go -> dive -> tap ... then "final" (a hole under the table) -> done

      const center = () => hero.x + hero.width / 2;
      const loX = () => Math.ceil(hero.width / 2) + 4, hiX = () => env.LW - Math.ceil(hero.width / 2) - 4;
      const lastX = () => Math.round(env.clamp(env.table.x - 10, loX(), hiX()));

      function pickX(x) {
        x = Math.round(env.clamp(x, 16, env.table.x - 50));
        for (let i = 0; i < 6 && holes.some((h) => Math.abs(h.x - x) < 18); i++) x += x < env.LW * 0.4 ? 18 : -18;
        return Math.round(env.clamp(x, 16, env.table.x - 50));
      }

      function arrived() {
        phase = "dive";
        const x = pending.x, last = pending.last;
        pending = null;
        hero.busy(2); hero.face(1); hero.jump();
        env.ground.dig(x); sfx.play(WHUMP);
        hero.say(last ? "..." : "DIG!", 0.7);
        setTimeout(() => { env.ground.dig(x + 2); sfx.play(WHUMP); }, REDUCED ? 60 : 280);
        setTimeout(() => (last ? finale(x) : sweet(x)), REDUCED ? 120 : 620);
      }

      function sweet(x) {
        const sp = SWEETS[pops % 3];
        pops++;
        sfx.play(POP);
        env.ground.drop({ sprite: sp, x: x - 3, y: FEET - 2, vx: (pops % 2 ? 1 : -1) * 22, vy: -92, kind: "item" });
        burst(x, FEET, 14, { min: 15, max: 50, up: 30, colors: ["H", "Y", "p", "W"] });
        env.floatText(["YUM!", "SWEET!", "OOH!"][pops - 1], x, FEET - 14, "Y");
        hero.say(["NOM!", "NOM NOM!", "YUM!"][pops - 1], 1);
        if (!found) { found = true; env.momentFound(); }
        phase = pops >= 3 ? "final" : "tap";
        if (phase === "final") setTimeout(() => sfx.play([1047, 1319, 1568].map((freq, i) => ({ freq, dur: 0.1, type: "triangle", vol: 0.08, at: i * 0.07 }))), 600);
      }

      function finale(x) {
        fin = true; phase = "done";
        sfx.play(FANFARE);
        banner("SURPRISE!", "p", 2.8, true);
        const a = env.centerpiece && env.centerpiece.anchor ? env.centerpiece.anchor : { x: env.table.x + 20, y: FEET - 24 };
        burst(a.x, a.y, 60, { min: 25, max: 85, up: 55 });
        burst(x, FEET, 30, { min: 20, max: 60, up: 45, colors: ["H", "Y", "p", "W"] });
        for (let i = 0; i < 7; i++) setTimeout(() => env.ground.drop({ sprite: SWEETS[i % 3], x: x - 24 + i * 7, y: FEET - 34 - (i % 3) * 8, vx: (i - 3) * 6, vy: -10, kind: "item" }), REDUCED ? 0 : i * 110);
        hero.jump(); hero.say("SURPRISE!", 1.6);
        setTimeout(() => { phase = "done"; }, 1500);
      }

      HB.packs.moments["birthday/beach-sunset/bunny"].peek = () => ({ phase, pops, holes: holes.length, pend: pending ? Math.round(pending.x) : null });

      return {
        update(dt) {
          t += dt;
          if (pending) {
            pending.t += dt;
            hero.busy(2);
            if (pending.t > 6) { pending = null; phase = pops >= 3 ? "final" : "tap"; }
            else if (Math.abs(center() - pending.x) < 5 && hero.state === "idle") {
              pending.settle += dt;
              if (pending.settle > 0.1) arrived();
            }
          }
        },

        drawMid(ctx) {
          for (const h of holes) { // a dark hole with a pile of sand on one side
            for (let i = -4; i <= 4; i++) dot(ctx, h.x + i, FEET + 3, Math.abs(i) > 3 ? "I" : "M");
            for (let i = -3; i <= 3; i++) dot(ctx, h.x + i, FEET + 2, "I");
            for (let i = 0; i < 6; i++) dot(ctx, h.x + 5 + (i % 4), FEET + 2 - Math.floor(i / 4), i % 3 ? "H" : "Y");
          }
          if (phase === "final") { // the glowing hole under the table
            const x = lastX(), a = REDUCED ? 1 : Math.floor(t * 4) % 2;
            for (let i = -5; i <= 5; i++) { dot(ctx, x + i, FEET + 3, a && Math.abs(i) > 3 ? "Y" : "M"); dot(ctx, x + i, FEET + 2, Math.abs(i) < 4 ? "K" : "I"); }
            if (a) { dot(ctx, x - 6, FEET, "W"); dot(ctx, x + 6, FEET + 1, "Y"); }
            dot(ctx, x, FEET - 3 - a, "Y"); dot(ctx, x, FEET - 5 - a, "Y"); dot(ctx, x - 1, FEET - 4 - a, "W"); dot(ctx, x + 1, FEET - 4 - a, "W");
          }
        },

        click(x, y) {
          if (pending || phase === "dive" || phase === "done" || y < GROUND + 2) return false;
          if (phase === "final") {
            const lx = lastX();
            if (!env.inBox(x, y, lx - 9, FEET - 8, 18, 16)) return false;
            pending = { x: lx, t: 0, settle: 0, last: true };
            holes.push({ x: lx, t });
            phase = "go";
            hero.walkTo(lx - hero.width / 2, true); hero.busy(3);
            return true;
          }
          // Reserve the foreground for the carrot game, even on a phone.
          if (phase !== "tap" || y >= FEET + 3 || x > env.table.x - 40) return false;
          const hx = pickX(x);
          holes.push({ x: hx, t });
          pending = { x: hx, t: 0, settle: 0, last: false };
          phase = "go";
          hero.walkTo(hx - hero.width / 2, true); hero.busy(3);
          return true;
        },

        next() {
          if (phase === "final") return [lastX(), FEET + 2];
          if (phase === "tap") return [Math.round(env.LW * (0.16 + 0.17 * pops)), FEET + 1];
          return null;
        },
      };
    },
  };
})(window.HB);
