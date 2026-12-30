window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const HALF = 11;
  function shell(rise, [body, rib, light], flip = false) {
    const rows = [];
    for (let y = 0; y < rise; y++) {
      const half = Math.round(HALF * Math.sqrt(1 - ((rise - y - 0.5) / rise) ** 2)), wide = Math.max(3, half);
      let row = "";
      for (let x = -HALF; x <= HALF; x++) {
        const line = Math.round((x / (wide + 1)) * 4);
        row += Math.abs(x) > wide ? "." : Math.abs(x) === wide || y === 0 ? "K" : Math.abs((x / (wide + 1)) * 4 - line) < 0.18 ? rib : x < -2 && y < rise * 0.5 ? light : body;
      }
      rows.push(row);
    }
    return flip ? rows.reverse() : rows;
  }
  const OUTSIDE = ["D", "P", "g"], INSIDE = ["p", "m", "W"];
  const TOP_SHELL = shell(10, OUTSIDE), LOW_SHELL = shell(5, OUTSIDE, true), LINING = Array.from({ length: 14 }, (_, i) => shell(Math.max(4, i), INSIDE));
  const PEARL = ["...KKK...", ".KKWWWKK.", ".KWWWCCK.", "KWWWCCCgK", "KWWCCCCgK", "KWCCCCggK", ".KCCCggK.", ".KKgggKK.", "...KKK..."];
  const VERSES = [523, 659, 784, 1047, 1319, 1047, 1175, 1568];

  HB.packs.moments["valentines/beach-sunset/cat"] = {
    id: "pearl-surprise",
    hint: "Psst... knock on the clam. Then knock again",
    create(env) {
      const { REDUCED, draw, dot, inBox, sfx, hearts, burst, banner, floatText, state, hero, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint } = HB.valentinesKit(env);
      const CX = 54, BASE = FEET + 2, SEAM = BASE - LOW_SHELL.length;
      let knocks = 0, waiting = false, gap = 0, target = 0, blush = false, pearl = false;

      const snap = () => sfx.play([{ noise: true, freq: 1100, dur: 0.06, vol: 0.22, q: 0.9 }, { freq: 160, dur: 0.1, type: "square", vol: 0.08 }]);
      const ready = (seconds) => after(seconds, () => { waiting = false; });
      const ANSWERS = [
        () => {
          hero.say("KNOCK KNOCK", 1);
          after(1.1, () => { target = 5; sfx.play([{ freq: 260, dur: 0.3, type: "sawtooth", vol: 0.04, slide: 120 }]); });
          after(1.8, () => floatText("NO.", CX, SEAM - 24, "W"));
          after(2.7, () => { target = 0; gap = 0; snap(); hero.jump(); hero.say("!", 0.8); });
          ready(3.4);
        },
        () => {
          hero.say("MEOW?", 0.9);
          after(1, () => { target = 5; });
          after(1.6, () => floatText("GO AWAY!", CX, SEAM - 24, "Y"));
          after(2.4, () => {
            target = 0; gap = 0; snap();
            hero.jump(); hero.say("OW!", 1.1);
            burst(CX - 8, SEAM - 4, 10, { colors: ["Y", "W"], min: 12, max: 32, up: 16 });
          });
          ready(3.6);
        },
        () => {
          pn().say("PLEASE? ♥", 1.6);
          tune([784, 988, 1175], { gap: 0.12, vol: 0.07 });
          after(1.7, () => { target = 5; blush = true; });
          after(2.4, () => floatText("OH... OK.", CX, SEAM - 24, "p"));
          after(3.5, () => {
            target = 13; pearl = true;
            tune(VERSES, { gap: 0.17, vol: 0.1, dur: 0.4 });
            hearts(CX, SEAM - 14, 6);
            burst(CX, SEAM - 8, 30, { colors: ["W", "C", "p", "Y"], min: 14, max: 50, up: 30 });
          });
          after(4.6, () => { hero.say("OOOH!", 1.6); });
          after(5.4, () => banner("WHAT A PEARL!", "p", 2.8));
          after(6.6, () => { hero.say("♥", 1.8); pn().say("♥", 1.8); });
          after(9.4, () => { target = 0; gap = 0; pearl = false; blush = false; snap(); floatText("CLOSED!", CX, SEAM - 16, "W"); });
          after(10.6, () => { knocks = 0; waiting = false; release(); });
        },
      ];

      return {
        click(x, y) {
          if (waiting || !pn() || !inBox(x, y, CX - 12, SEAM - 12, 25, 21)) return false;
          env.momentFound();
          waiting = true;
          sfx.play([{ freq: 220, dur: 0.05, type: "square", vol: 0.1 }, { freq: 220, dur: 0.05, type: "square", vol: 0.1, at: 0.14 }]);
          seat(CX - 34, CX + 11);
          return true;
        },
        update(dt) {
          tick(dt);
          if (waiting && knocks < ANSWERS.length && seated() && !ANSWERS.busy) { ANSWERS.busy = true; ANSWERS[knocks++](); }
          if (!waiting) ANSWERS.busy = false;
          gap = REDUCED ? target : gap + env.clamp(target - gap, -dt * 40, dt * (target > 6 ? 10 : 16));
        },
        drawMid(ctx) {
          const open = Math.round(gap), top = SEAM - open - TOP_SHELL.length + 1;
          if (pearl && open > 8) {
            ctx.save(); ctx.fillStyle = env.P.W;
            for (const [r, alpha] of [[26, 0.1], [18, 0.14], [11, 0.2]]) {
              ctx.globalAlpha = alpha;
              const size = r + (REDUCED ? 0 : Math.round(Math.sin(env.beat(3, env.TAU))));
              for (let y = -size; y <= size; y++) { const half = Math.round(Math.sqrt(size * size - y * y)); ctx.fillRect(CX - half, SEAM - 6 + y, half * 2 + 1, 1); }
            }
            ctx.restore();
          }
          if (pearl) draw(ctx, LINING[open], CX - HALF, SEAM + 1 - LINING[open].length);
          else if (open) for (let y = SEAM - open; y <= SEAM; y++) for (let x = -9; x <= 9; x++) dot(ctx, CX + x, y, "K");
          if (!pearl) draw(ctx, TOP_SHELL, CX - HALF, top);
          if (pearl && open > 6) draw(ctx, PEARL, CX - 4, SEAM - 7);
          draw(ctx, LOW_SHELL, CX - HALF, SEAM);
          if (open > 3 && !pearl) for (const side of [-1, 1]) {
            const x = CX + side * 4, y = SEAM - open + 1;
            for (let i = -1; i <= 1; i++) for (let j = 0; j < 3; j++) dot(ctx, x + i, y + j, "W");
            dot(ctx, x, y + 1, "K"); dot(ctx, x, y + 2, "K");
            if (blush) { dot(ctx, x + side * 3, y + 3, "p"); dot(ctx, x + side * 4, y + 3, "p"); }
            else for (let i = -1; i <= 1; i++) dot(ctx, x + i, y, i === -side ? "K" : "D");
          }
          if (!waiting) glint(ctx, CX + 12, SEAM - 10);
        },
        next() { return waiting || !pn() ? null : [CX, SEAM - 3]; },
      };
    },
  };
})(window.HB);
