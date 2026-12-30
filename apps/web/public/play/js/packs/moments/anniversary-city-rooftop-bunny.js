/* ==========================================================================
   MOMENT: anniversary + city-rooftop + bunny   RAIN OR SHINE
   A red valve sits on the water tower's pipe. Tap it: both bunnies hop over and one hops on the
   wheel. The sleepy tower wakes and sends a stream of water down on them (the joke). When it is
   shut off again, the spray catches the lamp light and a rainbow arcs over the two of them.
   Hooks: docs/architecture.md, "Combos".
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const WHEEL = [
    ["..KKK..", ".KRRRK.", "KRRKRRK", "KRKKKRK", "KRRKRRK", ".KRRRK.", "..KKK.."],
    ["..KKK..", ".KRKRK.", "KRKRRRK", "KRRKRRK", "KRRRKRK", ".KRKRK.", "..KKK.."],
  ];
  const BANDS = ["R", "O", "Y", "G", "S", "D"];
  const HEART = [".KK.KK.", "KWpKpmK", "KpppmmK", ".KpmmK.", "..KmK..", "...K..."];

  HB.packs.moments["anniversary/city-rooftop/bunny"] = {
    id: "rain-or-shine",
    hint: "Psst... the water tower has a valve",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, burst, banner, floatText, hearts, state, FEET } = env;
      const { BOX, plink, hero, pn, after, tick } = HB.anniversaryKit(env);
      const { busy, tank } = HB.packs.sceneries["city-rooftop"].stage;
      const VX = () => Math.max(40, tank.x + 4), WALL = 90, SPOUT = WALL + 9, BASE = FEET - 4, R = 26;
      let phase = "ready", resend = 0, wheel = 0, stream = false, drops = 0, bow = 0;

      const spotH = () => VX() - 18 + 1.3, spotP = () => VX() + 10 + 1.3;
      const near = () => { const p = pn(); return Math.abs(hero.x - spotH()) < 3 && Math.abs(p.x - spotP()) < 3 && hero.state === "idle" && p.state === "idle"; };

      function open() {
        phase = "open";
        hero.face(1); pn().face(-1);
        hero.jump();
        sfx.play([{ freq: 220, dur: 0.3, type: "sawtooth", vol: 0.06, slide: 120 }, { freq: 330, dur: 0.15, type: "square", vol: 0.05, at: 0.2 }]);
        floatText("CREEEAK", VX() + 3, WALL - 6, "W");
        tank.wake = 7;
        after(0.5, () => { wheel = 1; });
        after(REDUCED ? 0.3 : 0.9, () => {
          phase = "soak"; stream = true;
          floatText("HUH?", tank.x + 10, tank.y - 4, "W");
          sfx.play([{ noise: true, freq: 2200, dur: 1.8, vol: 0.11, q: 0.3 }]);
          after(0.4, () => { hero.say("BRR!", 1.2); pn().say("BRR!", 1.2); });
          after(1.1, () => { hero.jump(); pn().jump(); });
          after(2.0, shut);
        });
      }
      function shut() {
        phase = "shut"; stream = false; wheel = 0;
        sfx.play([{ freq: 300, dur: 0.2, type: "square", vol: 0.06, slide: -120 }]);
        floatText("SPLOOSH", VX() + 4, FEET - 14, "S");
        burst(VX() + 4, FEET - 4, 24, { colors: ["S", "C", "W"], min: 14, max: 44, up: 36 });
        after(0.9, () => {
          phase = "bow"; bow = REDUCED ? 1 : 0;
          sfx.play([523, 659, 784, 1047, 1319].map((freq, i) => ({ freq, dur: 0.5, type: "sine", vol: 0.06, at: i * 0.16 })));
          banner("RAIN OR SHINE", "p", 2.8);
          hearts(VX() + 4, FEET - 20, 5);
          hero.jump(); pn().jump();
          hero.say("♥", 2.4); pn().say("♥", 2.4);
          busy.fill(4);
        });
        after(5.4, () => { phase = "fade"; });
        after(6.6, () => { hero.busy(0); pn().busy(0); bow = 0; phase = "ready"; });
      }

      const rainbowLit = () => phase === "bow" || (phase === "fade" && (REDUCED || Math.floor(env.beat(10, 2)) % 2 === 0));
      /** Behind the bunnies, so it frames them. */
      function rainbow(ctx) {
        const cx = VX() + 4, end = Math.PI + Math.PI * bow;
        ctx.save(); ctx.globalAlpha = 0.85;
        BANDS.forEach((c, b) => {
          const r = R - b * 2;
          for (let i = 0; i <= r * 6; i++) { const a = Math.PI + (Math.PI * i) / (r * 6); if (a > end) break; dot(ctx, cx + Math.cos(a) * r, BASE + Math.sin(a) * r, c); dot(ctx, cx + Math.cos(a) * (r - 1), BASE + Math.sin(a) * (r - 1), c); }
        });
        ctx.restore();
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, VX() - 3, WALL - 2, 15, 13)) return false;
          env.momentFound();
          phase = "gather";
          plink(sfx, BOX[1]);
          floatText("TURN IT!", VX() + 3, WALL - 8, "Y");
          return true;
        },
        update(dt) {
          tick(dt);
          if (bow < 1 && phase === "bow") bow = Math.min(1, bow + dt / 1.6);
          const p = pn();
          if (phase === "ready" || !p) return;
          hero.busy(2); p.busy(2);
          if (phase === "gather" && (resend -= dt) <= 0) {
            resend = 0.3;
            if (near()) open();
            else if (hero.state !== "jump") { hero.walkTo(spotH() + 1.3 * Math.sign(spotH() - hero.x)); p.walkTo(spotP() + 1.3 * Math.sign(spotP() - p.x)); }
          }
          if (stream && !REDUCED && (drops -= dt) <= 0) { drops = 0.12; burst(VX() + 4, FEET - 3, 4, { colors: ["S", "C", "W"], min: 10, max: 30, up: 22 }); }
        },
        drawMid(ctx) {
          const x = VX();
          for (let y = WALL - 3; y < WALL + 4; y++) { dot(ctx, x + 3, y, "K"); dot(ctx, x + 4, y, "g"); dot(ctx, x + 5, y, "K"); }
          draw(ctx, WHEEL[wheel && !REDUCED ? Math.floor(env.beat(8, 2)) % 2 : 0], x + 1, WALL);
          for (let y = SPOUT; y < SPOUT + 2; y++) { dot(ctx, x + 3, y, "K"); dot(ctx, x + 4, y, "g"); dot(ctx, x + 5, y, "K"); }
          if (phase === "ready" && (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0)) for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, x + 10 + i, WALL + 1 + j, i || j ? "W" : "Y");
          if (stream) for (let y = SPOUT + 2; y < FEET; y++) { const on = REDUCED || (y + Math.floor(env.beat(30, 4))) % 4 < 3; if (on) { dot(ctx, x + 4, y, "S"); dot(ctx, x + 5, y, y % 3 ? "C" : "W"); } }
          if (bow > 0 && rainbowLit()) rainbow(ctx);
        },
        drawFront(ctx) {
          if (bow >= 1 && rainbowLit()) draw(ctx, HEART, VX() + 1, BASE - R - 9 - (REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU)))));
        },
        next() { return phase === "ready" && pn() ? [VX() + 4, WALL + 4] : null; },
      };
    },
  };
})(window.HB);
