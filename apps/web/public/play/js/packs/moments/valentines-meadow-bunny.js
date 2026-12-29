window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PETAL = [".KKK.", "KWWWK", "KWWgK", "KWggK", ".KKK."];
  const EYE = [".KKK.", "KYYOK", "KYOYK", "KOYOK", ".KKK."];
  const CARROT = ["G..G..G", ".GLGLG.", "..GGG..", ".KKGKK.", "KOYOOOK", "KOYOOOK", ".KOOOK.", ".KOOOK.", "..KOK..", "...K..."];
  const PETALS = 6;
  const SCALE = [523, 494, 587, 523, 659, 330];

  HB.packs.moments["valentines/meadow/bunny"] = {
    id: "love-me-carrots",
    hint: "Psst... ask the daisy a question",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, state, hero, particles, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const DX = 54, HEAD = FEET - 19;
      let phase = "ready", left = PETALS, wait = 0, carrot = -1, droop = 0;

      const petalAt = (i) => { const q = -Math.PI / 2 + (i / PETALS) * Math.PI * 2; return [DX + Math.round(Math.cos(q) * 5), HEAD + droop + Math.round(Math.sin(q) * 5)]; };
      function pluck() {
        const nth = PETALS - left, [x, y] = petalAt(left - 1), sad = nth % 2 === 1, last = left === 1;
        left--;
        wait = 1.15;
        particles.push({ kind: "sprite", grid: PETAL, x, y, vx: (nth % 2 ? 1 : -1) * 9, vy: -8, g: 26, drag: 1, life: 1.6, max: 1.6 });
        sfx.play([{ freq: SCALE[nth], dur: 0.2, type: "triangle", vol: 0.12, slide: last ? -120 : 0 }]);
        floatText(sad ? "LOVES ME NOT" : "LOVES ME!", DX, HEAD - 16, sad ? "S" : "p");
        if (!last) return;
        phase = "sad";
        droop = 3;
        after(0.8, () => hero.say("OH NO...", 1.8));
        after(2.8, () => { pn().say("AHEM.", 1.1); sfx.play([{ freq: 620, dur: 0.08, type: "square", vol: 0.06 }, { freq: 520, dur: 0.1, type: "square", vol: 0.06, at: 0.12 }]); });
        after(3.9, () => { pn().jump(); carrot = 0; });
        after(4.7, () => {
          droop = 0;
          floatText("LOVES ME!", DX, HEAD - 22, "p");
          hero.jump(); hero.say("PHEW! ♥", 2);
          tune([523, 659, 784, 1047, 784, 1047], { gap: 0.13 });
          hearts(DX, HEAD - 10, 7);
          burst(DX, HEAD - 6, 30, { colors: ["O", "Y", "p", "W"], min: 14, max: 46, up: 32 });
        });
        after(6, () => banner("CARROTS DON'T LIE!", "p", 2.8));
        after(9, () => { left = PETALS; carrot = -1; release(); phase = "ready"; });
      }

      return {
        click(x, y) {
          if (!pn() || !inBox(x, y, DX - 9, HEAD - 9, 19, 29)) return false;
          if (phase === "pluck") { if (wait < 0.8) wait = 0; return true; }
          if (phase !== "ready") return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 784, dur: 0.14, type: "triangle", vol: 0.1 }]);
          seat(DX - 31, DX + 10);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) { phase = "pluck"; wait = 0.4; }
          if (phase === "pluck" && (wait -= dt) <= 0) pluck();
          if (carrot >= 0 && carrot < 1) carrot = REDUCED ? 1 : Math.min(1, carrot + dt * 1.5);
        },
        drawMid(ctx) {
          const sway = REDUCED || phase !== "ready" ? 0 : Math.round(Math.sin(env.beat(1.6, env.TAU)) * 0.7);
          for (let y = HEAD + droop + 2; y <= FEET + 1; y++) { dot(ctx, DX, y, "L"); dot(ctx, DX + 1, y, "T"); }
          for (const [dx, dy] of [[-1, 8], [-2, 7], [-3, 7], [2, 11], [3, 10], [4, 10]]) { dot(ctx, DX + dx, HEAD + dy, "L"); dot(ctx, DX + dx, HEAD + dy + 1, "T"); }
          for (let i = 0; i < left; i++) { const [x, y] = petalAt(i); draw(ctx, PETAL, x - 2 + sway, y - 2); }
          draw(ctx, EYE, DX - 2 + sway, HEAD + droop - 2);
          if (phase === "ready") glint(ctx, DX + 10, HEAD - 7);
        },
        drawFront(ctx) {
          if (carrot < 0) return;
          const p = pn(), x0 = p ? p.headX - 8 : DX, y0 = p ? p.y + 14 : HEAD, u = carrot;
          draw(ctx, CARROT, x0 + (DX - 3 - x0) * u, y0 + (HEAD + droop - 11 - y0) * u - Math.sin(u * Math.PI) * 14);
        },
        next() { return phase === "ready" && pn() ? [DX, HEAD + 6] : null; },
      };
    },
  };
})(window.HB);
