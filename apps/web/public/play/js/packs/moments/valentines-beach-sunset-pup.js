window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const W = 27, H = 21;
  function buildCastle(outline) {
    const g = Array.from({ length: H + 1 }, () => Array(W + 2).fill("."));
    const fill = (x, y, w, h, c) => { for (let r = y; r < y + h; r++) for (let i = x; i < x + w; i++) g[r][i] = c; };
    const block = (x, y, w, h) => {
      fill(x, y, w, h, "Y"); fill(x + w - 1, y, 1, h, "O");
      for (let i = 1; i < w; i += 2) g[y][x + i] = ".";
    };
    block(8, 13, 13, 9); block(2, 8, 7, 14); block(20, 8, 7, 14); block(10, 5, 9, 17);
    fill(12, 15, 5, 7, "K"); fill(13, 14, 3, 1, "K");
    for (const [x, y] of [[4, 12], [22, 12], [13, 9]]) fill(x, y, 2, 3, "K");
    for (const [x, y] of [[3, 18], [7, 16], [21, 18], [25, 15], [11, 13], [17, 12]]) g[y][x] = "O";
    return outline(g.map((r) => r.join("")));
  }
  const PAIL = ["..KKKKK..", ".K.....K.", "KKKKKKKKK", "KAEEEEEAK", "KEWEEWEEK", ".KEWWEEK.", ".KEEWEAK.", "..KKKKK.."];
  const CRAB = ["K.K.....K.K", "KEK.....KEK", ".KEKKKKKEK.", "..KWKEWKK..", ".KEEEEEEEK.", ".KpEKKKEpK.", "K.KKKKKKK.K"];
  const CROWN = ["Y.Y.Y", "YYYYY", "YSYSY"];
  const FLAG = ["KKKKKK.", "KEpEEEK", "KEEEEK.", "KEEEEEK", "KKKKKK.", "K......", "K......", "K......"];
  const DIG = [330, 0, 392, 0, 440, 0, 523];
  const FANFARE = [523, 523, 523, 698, 0, 659, 698, 880, 0, 784, 880, 1047];

  HB.packs.moments["valentines/beach-sunset/pup"] = {
    id: "sandcastle-for-two",
    hint: "Psst... somebody left a pail in the sand",
    create(env) {
      const { REDUCED, draw, inBox, sfx, hearts, burst, banner, floatText, state, hero, ground, FEET } = env;
      const { pn, after, tune, seat, seated, release, tick, glint, outline } = HB.valentinesKit(env);
      const CASTLE = buildCastle(outline);
      const CX = 58, BASE = FEET + 3, LEFT = CX - 14, TOP = BASE - CASTLE.length;
      let phase = "ready", height = 0, goal = 0, royals = 0, moving = false, sold = false, flag = 0;

      function board(ctx, text, cx, y) {
        const w = text.length * 4 + 3;
        for (let r = 0; r < 9; r++) for (let c = 0; c < w; c++) env.dot(ctx, cx - (w >> 1) + c, y + r, r === 0 || r === 8 || c === 0 || c === w - 1 ? "K" : "W");
        HB.font.text(ctx, text, cx - (w >> 1) + 2, y + 2, { color: "E", outline: null });
      }
      function build() {
        phase = "wait";
        tune(DIG, { gap: 0.2, vol: 0.08 });
        for (let i = 0; i < 3; i++) after(0.2 + i * 0.75, () => {
          ground.dig(CX + (i % 2 ? 16 : -16));
          (i % 2 ? pn() : hero).jump();
          goal = (i + 1) / 3;
          floatText(["DIG!", "PAT PAT!", "TA-DA!"][i], CX, TOP - 4 - i * 5, "W");
        });
        after(3, () => { hero.say("OUR HOUSE!", 1.4); hearts(CX, TOP, 3); });
        after(4.7, () => { moving = true; tune(FANFARE, { gap: 0.11, type: "square", vol: 0.05, dur: 0.1 }); });
        after(6.4, () => { sold = true; sfx.play([{ noise: true, freq: 500, dur: 0.08, vol: 0.2, q: 0.8 }]); floatText("MINE!", CX, TOP - 14, "Y"); });
        after(7.2, () => { hero.say("HEY!", 1.2); pn().say("HEY!", 1.2); });
        after(8.9, () => { floatText("GUESTS WELCOME!", CX + 6, TOP - 14, "p"); tune([659, 784, 1047], { gap: 0.13 }); flag = 0.01; hearts(CX, TOP - 4, 6); });
        after(10.2, () => { banner("HOME SWEET HOME!", "p", 2.8); burst(CX, TOP, 26, { colors: ["E", "p", "Y", "W"], min: 14, max: 46, up: 30 }); hero.jump(); pn().jump(); });
        after(13, () => { moving = false; sold = false; flag = 0; goal = 0; release(); phase = "ready"; });
      }

      return {
        click(x, y) {
          if (phase !== "ready" || !pn() || !inBox(x, y, CX - 8, FEET - 11, 17, 16)) return false;
          env.momentFound();
          phase = "walk";
          sfx.play([{ freq: 440, dur: 0.1, type: "square", vol: 0.06 }, { freq: 587, dur: 0.14, type: "square", vol: 0.06, at: 0.1 }]);
          seat(CX - 38, CX + 14);
          return true;
        },
        update(dt) {
          tick(dt);
          if (phase === "walk" && seated()) build();
          const slide = (from, to, speed) => (REDUCED ? to : from + env.clamp(to - from, -dt * speed, dt * speed));
          height = slide(height, goal, 0.9);
          royals = slide(royals, +moving, 0.8);
          if (flag) flag = Math.min(1, flag + dt * 2);
        },
        drawMid(ctx) {
          if (phase === "ready" && !height) { draw(ctx, PAIL, CX - 4, FEET - 7); glint(ctx, CX + 7, FEET - 8); return; }
          if (flag) draw(ctx, FLAG, CX, TOP + 6 - Math.round(flag * 9));
          const show = Math.round(height * CASTLE.length);
          draw(ctx, CASTLE.slice(0, show), LEFT, BASE - show);
        },
        drawFront(ctx) {
          if (royals > 0) [-1, 1].forEach((side, i) => {
            const x = CX - 5 + side * Math.round(4 + royals * 7), y = FEET + 3 + (REDUCED ? 0 : (Math.floor(env.beat(7, 2)) + i) % 2);
            draw(ctx, CRAB, x, y, i ? { swaps: { E: "p", p: "W" } } : undefined);
            draw(ctx, CROWN, x + 3, y - 2);
          });
          if (sold) board(ctx, "SOLD", CX, FEET - 11);
        },
        next() { return phase === "ready" && pn() ? [CX, FEET - 3] : null; },
      };
    },
  };
})(window.HB);
