/* ==========================================================================
   MOMENT: anniversary + meadow + cat   CLOUD WATCHING
   Three small clouds drift over the hill. Tap one and the two cats settle back to back on the
   grass; each cloud you tap glides to the middle of the sky and, when the third arrives, the
   three join into a heart. Then the cats' tails curl together.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  const CLOUD = [
    "...gggg...",
    ".ggWWWWgg.",
    "gWWWWWWWWg",
    ".gggggggg.",
  ];
  // the two tails, one coat each, curled into one heart (9 x 7); the stems run down to the grass
  const TAILS = [
    ".KKK.KKK.",
    "KDDDKPPPK",
    "KDWDDPPPK",
    ".KDDDPPK.",
    "..KDDPK..",
    "...KDK...",
    "...KPK...",
  ];
  const HEART = [".KK.KK.", "KWpKpmK", "KpppmmK", ".KpmmK.", "..KmK..", "...K..."];

  /* a heart of cloud, 19 x 16: the heart curve filled with cream, mist on its rim and lower right */
  function heartCloud() {
    const W = 19, H = 16, grid = [];
    const inside = (x, y) => {
      const u = ((x + 0.5) / W - 0.5) * 2.5, v = -(((y + 0.5) / H) - 0.45) * 2.6;
      return Math.pow(u * u + v * v - 1, 3) - u * u * v * v * v <= 0;
    };
    for (let y = 0; y < H; y++) {
      let row = "";
      for (let x = 0; x < W; x++) {
        if (!inside(x, y)) { row += "."; continue; }
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        row += edge || (x + y > W * 0.85 && inside(x + 1, y + 1) === false) ? "g" : "W";
      }
      grid.push(row);
    }
    return grid;
  }

  HB.packs.moments["anniversary/meadow/cat"] = {
    id: "cloud-watching",
    hint: "Psst... tap a little cloud",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      const BIG = heartCloud();
      const hx = () => cx(), hy = () => 26 - Math.round(env.SKY * 0.3);
      const base = [[0.3, 22], [0.52, 38], [0.74, 28]];
      const clouds = base.map(([f, y], i) => ({ f, y, ph: i * 2.1, state: "drift", t: 0, x0: 0, y0: 0, x: 0, y: y }));
      let t = 0, phase = "idle", placed = 0, done = false, doneT = 0, resend = 0, curl = -1;

      const slot = (i) => [[-8, 3], [8, 3], [0, 10]][i];
      const where = (c) => ({ x: c.state === "drift" ? c.f * env.LW + (REDUCED ? 0 : Math.sin(t * 0.25 + c.ph) * 5) : c.x, y: c.state === "drift" ? c.yb : c.y });
      clouds.forEach((c, i) => { c.yb = base[i][1]; });

      const heroX = () => cx() - 26, partX = () => cx();
      const arranged = () => { const p = pn(); return p && Math.abs(hero.x - heroX()) < 2 && Math.abs(p.x - partX()) < 2; };
      function arrange() { const p = pn(); hero.walkTo(heroX(), false); if (p) p.walkTo(partX(), false); }

      return {
        click(x, y) {
          const p = pn();
          if (!p || done) return false;
          for (const c of clouds) {
            if (c.state !== "drift") continue;
            const w = where(c);
            if (!inBox(x, y, w.x - 3, w.y - 4, 16, 10)) continue;
            env.momentFound();
            c.state = "fly"; c.t = 0; c.x0 = w.x; c.y0 = w.y; c.slot = placed + clouds.filter((o) => o.state === "fly").length - 1;
            c.x = w.x; c.y = w.y;
            plink(sfx, BOX[c.slot % BOX.length + 1]);
            burst(w.x + 5, w.y + 2, 6, { colors: ["W", "g", "Y"], min: 6, max: 18, up: 8 });
            if (phase === "idle") { phase = "settle"; hero.busy(40); p.busy(40); arrange(); }
            return true;
          }
          return false;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          for (const c of clouds) {
            if (c.state !== "fly") continue;
            c.t += dt;
            const u = clamp(c.t / (REDUCED ? 0.01 : 2.2), 0, 1), k = u * u * (3 - 2 * u);
            const s = slot(c.slot);
            c.x = c.x0 + (hx() + s[0] - 5 - c.x0) * k;
            c.y = c.y0 + (hy() + s[1] - c.y0) * k;
            if (u >= 1) { c.state = "set"; placed++; plink(sfx, BOX[placed + 1], 0, 0.08); }
          }
          const p = pn();
          if (p && phase !== "idle") {
            hero.busy(2); p.busy(2);
            if (!arranged() && hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; arrange(); }
            if (arranged() && hero.state !== "jump") { hero.face(-1); p.face(1); }
          }
          if (!done && placed >= 3 && arranged()) {
            done = true; doneT = 0;
            plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.18); plink(sfx, BOX[4], 0.36); plink(sfx, BOX[5], 0.54);
            hearts(hx(), hy() + 12, 3);
            banner("CLOUD WATCHING", "p", 2.6);
            after(1.4, () => { curl = 0; hearts(cx(), FEET - 20, 3); hero.say("♥", 2.4); p.say("♥", 2.4); sfx.play([{ freq: 420, dur: 0.35, type: "sine", vol: 0.05, slide: 60 }]); });
            after(8, () => { hero.busy(0); p.busy(0); });
          }
          if (done) doneT += dt;
          if (curl >= 0) curl += dt;
        },
        drawBack(ctx) {
          if (done) {
            const a = clamp(doneT / 1.2, 0, 1);
            ctx.save(); ctx.globalAlpha = a;
            draw(ctx, BIG, hx() - 9, hy() - 3);
            ctx.restore();
            if (!REDUCED && doneT > 1.2 && Math.floor(t * 1.5) % 4 === 0) dot(ctx, hx() + 11, hy() - 2, "W");
            return;
          }
          clouds.forEach((c) => {
            const w = where(c);
            draw(ctx, CLOUD, w.x, w.y);
          });
          if (phase === "idle" && !REDUCED) {
            // a tiny glint on the nearest cloud says "tap me"
            const w = where(clouds[1]);
            if (Math.floor(t * 1.2) % 3 === 0) dot(ctx, w.x + 11, w.y - 1, "Y");
          }
        },
        drawFront(ctx) {
          if (curl >= 0) {
            const k = Math.min(1, curl / 1.2);
            // the curl rises from between the two rumps to a heart above them
            const top = FEET - 12 - Math.round(7 * k);
            draw(ctx, TAILS, cx() - 5, top);
          }
        },
        next() {
          if (!pn() || done) return null;
          const c = clouds.find((o) => o.state === "drift");
          if (!c) return null;
          const w = where(c);
          return [w.x + 5, w.y + 2];
        },
      };
    },
  };
})(window.HB);
