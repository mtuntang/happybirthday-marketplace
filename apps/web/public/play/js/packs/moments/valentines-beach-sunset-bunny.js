window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const SIGN = [
    "KKKKKKKKKKKKKKK",
    "KpppppppppppppK",
    "KppEEpEEpppKppK",
    "KpEEEEEEEppKKpK",
    "KpEEEEEEEKKKKKK",
    "KppEEEEEpppKKpK",
    "KpppEEEppppKppK",
    "KppppEppppppppK",
    "KKKKKKKKKKKKKKK",
    "......KWK......",
    "......KEK......",
    "......KWK......",
    "......KEK......",
    "......KWK......",
    ".....KKKKK.....",
  ];
  const SWAN = [
    ".......................KKKK.....",
    "......................KWWWWK....",
    "......................KWWKWKK...",
    "......................KWWWWOOK..",
    "......................KWWKKKK...",
    ".......................KWWK.....",
    "........................KWWK....",
    ".KK.....................KWWK....",
    "KWWK....................KWWK....",
    "KWWWKKKKKKKKKKKKKKKKKKKKWWWK....",
    "KWWWWWWWWWWWEEWEEWWWWWWWWWWK....",
    ".KWWWWWWWWWEEEEEEEWWWWWWWWgK....",
    ".KWWWWWWWWWWEEEEEWWWWWWWWgK.....",
    "..KgWWWWWWWWWEEEWWWWWWWggK......",
    "...KKgggWWWWWWEWWWWWgggKK.......",
    ".....KKKKKKKKKKKKKKKKKK.........",
  ];
  const HEADS = [
    ".............",
    "..W.W...p.p..",
    "..W.W...p.p..",
    "..W.W...p.p..",
    ".WWWWW.ppppp.",
    ".WKWKW.pKpKp.",
    ".WWpWW.ppWpp.",
    ".WWWWW.ppppp.",
  ];
  const SILLY = [
    "..KK.....KK..",
    ".KWWK...KWWK.",
    ".KWpK...KpWK.",
    ".KWpK...KpWK.",
    ".KWWKKKKKWWK.",
    "KWWWWWWWWWWWK",
    "KWKWWWWWWWKWK",
    "KWWKWWWWWKWWK",
    "KWKWWWWWWWKWK",
    "KWWWWWpWWWWWK",
    "KpWWKKKKKWWpK",
    "KpWWKEEEKWWpK",
    "KWWWWKEKWWWWK",
    ".KWWWWKWWWWK.",
  ];
  const GULL = [
    "...KKK.......",
    "..KWWWK......",
    "..KWKWOO.....",
    "KKKWWWKKKKKK.",
    "KgWWWWKPSSPKK",
    "KggWWWKPSSPKK",
    ".KgggWKKKKKK.",
    "..KKKKK......",
    "...O.O.......",
  ];
  const SERENADE = [392, 523, 659, 784, 659, 523, 440, 587, 698, 880, 698, 587, 494, 698, 784, 988, 784, 698, 523, 659, 784, 1047];

  HB.packs.moments["valentines/beach-sunset/bunny"] = {
    id: "tunnel-of-love",
    hint: "Psst... the tunnel of love is open",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, banner, floatText, state, hero, ground, particles, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint, outline } = HB.valentinesKit(env);
      const RIDERS = outline(HEADS);
      const SX = 54, WATER = 86, HOLES = [SX - 21, SX + 23], SPEED = 32;
      let phase = "ready", holes = false, boat = 0, shot = false, photo = 0;

      const lens = () => Math.round(env.LW * 0.56);
      function dive() {
        phase = "dive";
        hero.jump(); pn().jump();
        holes = true;
        HOLES.forEach((x) => ground.dig(x));
        floatText("WHEE!", SX, FEET - 34, "Y");
        after(0.5, () => { hero.hide(true); pn().hide(true); HOLES.forEach((x) => ground.dig(x)); });
        for (let i = 1; i < 5; i++) after(0.5 + i * 0.28, () => { ground.dig(HOLES[0] + (SX - HOLES[0]) * (i / 4)); ground.dig(HOLES[1] + (SX - HOLES[1]) * (i / 4)); });
        after(2, () => {
          phase = "sail"; boat = -34; shot = false;
          tune(SERENADE, { gap: 0.36, vol: 0.09, dur: 0.4 });
          if (REDUCED) { boat = lens() - 40; snap(); after(4.4, surface); }
        });
      }
      function snap() {
        shot = true;
        floatText("SAY CARROTS!", lens(), 26, "W");
        after(1, () => {
          particles.push({ kind: "flash", x: lens() - 6, y: 43, life: 0.2, max: 0.2 });
          sfx.play([{ noise: true, freq: 3000, dur: 0.06, vol: 0.18, q: 1 }, { freq: 1800, dur: 0.05, type: "square", vol: 0.05, at: 0.05 }]);
        });
        after(1.5, () => { photo = 4; sfx.play([{ freq: 400, dur: 0.4, type: "sine", vol: 0.06, slide: 300 }]); });
        after(2.2, () => banner("TUNNEL OF LOVE", "p", 2.6));
      }
      function surface() {
        phase = "ready";
        HOLES.forEach((x) => ground.dig(x));
        const p = pn();
        hero.hide(false); p.hide(false);
        hero.jump(); p.jump();
        p.say("AGAIN! ♥", 1.8);
        hearts(SX, FEET - 26, 5);
        after(1.6, () => { holes = false; release(); });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || holes) return hero.away && y > 88;
          if (!pn() || !inBox(x, y, SX - 9, FEET - 16, 19, 19)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 659, dur: 0.12, type: "triangle", vol: 0.1 }, { freq: 988, dur: 0.2, type: "triangle", vol: 0.1, at: 0.1 }]);
          seat(HOLES[0] - 12, HOLES[1] - 12);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) dive();
          if (photo > 0) photo = Math.max(0, photo - dt);
          if (phase !== "sail") return;
          if (!hero.away) { surface(); return; }
          if (REDUCED) return;
          boat += dt * SPEED;
          if (!shot && boat > lens() - 70) snap();
          if (Math.floor(state.t * 2) !== Math.floor((state.t - dt) * 2) && boat > 0) hearts(boat + 4, WATER - 12, 1);
          if (boat > env.LW + 4) surface();
        },
        drawBack(ctx) {
          if (phase !== "sail") return;
          const bob = REDUCED ? 0 : Math.round(Math.sin(env.beat(2.4, env.TAU))), x = Math.round(boat), y = WATER - SWAN.length + bob;
          draw(ctx, RIDERS, x + 7, y + 2);
          draw(ctx, SWAN, x, y);
          for (let k = 0; k < 16; k++) { const wx = x - 6 - k * 2 + (REDUCED ? 0 : Math.floor(env.beat(5, 3) + k) % 3); if (k % 3) { dot(ctx, wx, WATER - 1, "W"); dot(ctx, wx, WATER + (k % 2), "C"); } }
          for (let k = 3; k < 25; k += 3) dot(ctx, x + k + (REDUCED ? 0 : Math.floor(env.beat(4, 2)) % 2), WATER, "C");
          draw(ctx, GULL, lens() - 6, 38 + (REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU)) * 1.4)), { flip: true });
        },
        drawMid(ctx) {
          if (holes) for (const x of HOLES) for (let y = -2; y <= 2; y++) { const half = [6, 8, 9, 8, 6][y + 2]; for (let i = -half; i <= half; i++) dot(ctx, x + i, FEET + 2 + y, Math.abs(i) >= half - 1 || y === -2 ? "O" : "K"); }
          draw(ctx, SIGN, SX - 7, FEET - SIGN.length + 2);
          if (phase === "ready" && !holes) glint(ctx, SX + 10, FEET - 14);
        },
        drawOverlay(ctx) {
          if (photo <= 0) return;
          const w = 37, h = 36, x = Math.round(env.LW / 2 - w / 2), y = 14 - (REDUCED ? 0 : Math.round(Math.max(0, photo - 3.7) * 60));
          for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
            const edge = r === 0 || r === h - 1 || c === 0 || c === w - 1, inside = r > 2 && r < 23 && c > 2 && c < w - 3;
            dot(ctx, x + c, y + r, edge ? "K" : inside ? (r > 18 ? "B" : "S") : "W");
          }
          draw(ctx, SILLY, x + 5, y + 6);
          draw(ctx, SILLY, x + 19, y + 5, { swaps: { W: "p", p: "m" } });
          for (let c = 3; c < w - 3; c++) for (let r = 19; r < 23; r++) dot(ctx, x + c, y + r, r === 19 ? "K" : "W");
          HB.font.text(ctx, "♥ WHEE!", x + (w >> 1) + 1, y + 27, { color: "E", outline: null, align: "center" });
        },
        next() { return phase === "ready" && !holes && pn() ? [SX, FEET - 9] : null; },
      };
    },
  };
})(window.HB);
