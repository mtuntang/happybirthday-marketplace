/* ==========================================================================
   MOMENT: anniversary + meadow + bunny   FOUR-LEAF CLOVER
   Tufts of clover dot the grass. Tap one and the bunny hops over to search it while its
   partner watches: a ladybug, then a butterfly, and the third tuft hides a four-leaf clover.
   The bunny carries it to its partner and tucks it by the partner's ear.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  // a clover tuft, 7 x 5
  const TUFT = [
    "..LLL..",
    ".LGGGL.",
    "LGGTGGL",
    ".LGTGL.",
    "...T...",
  ];
  // a four-leaf clover, 9 x 9: four leaves round one stem, built from rows so the quadrants match
  const LEAF = [".LL.", "LGGL", "LGGL", ".LL."];
  const FOUR = (() => {
    const g = Array.from({ length: 9 }, () => Array(9).fill("."));
    [[0, 0], [5, 0], [0, 5], [5, 5]].forEach(([ox, oy]) => LEAF.forEach((r, y) => r.split("").forEach((c, x) => { if (c !== ".") g[oy + y][ox + x] = c === "G" ? "G" : "L"; })));
    for (let i = 0; i < 9; i++) { g[4][i] = g[4][i] === "." ? "T" : g[4][i]; g[i][4] = g[i][4] === "." ? "T" : g[i][4]; }
    g[4][4] = "Y";
    return g.map((r) => r.join(""));
  })();
  const LADYBUG = [".KKK.", "KRKRK", "KRRRK", ".K.K."];
  const BUTTERFLY = ["pK.Kp", "pppKp", "KmKmK"];
  const HEART = [".KK.KK.", "KWpKpmK", "KpppmmK", ".KpmmK.", "..KmK..", "...K..."];

  HB.packs.moments["anniversary/meadow/bunny"] = {
    id: "four-leaf-clover",
    hint: "Psst... search the clover",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      const spread = () => Math.min(32, env.LW * 0.13);
      const tufts = [-1, -0.7, -0.35, -0.1, 0.2, 0.45, 0.75, 1, 0.05].map((f, i) => ({ f, dy: [3, 7, 2, 8, 4, 8, 3, 6, 11][i], state: "fresh" }));
      const tx = (u) => Math.round(cx() + u.f * spread());
      const ty = (u) => FEET + u.dy - 4;
      let t = 0, searched = 0, act = null, bugs = [], carry = false, worn = false, wornT = 0, resend = 0, found = null;

      function walk(x) { hero.walkTo(clamp(x, 2, env.LW - 26), false); }
      function startSearch(u) {
        const p = pn();
        u.state = "search";
        act = { u, stage: "go", t: 0, n: searched + 1 };
        hero.busy(30); p.busy(30);
        walk(tx(u) - 12);
        p.walkTo(clamp(tx(u) + 22, 2, env.LW - 26), false);
        plink(sfx, BOX[1 + (act.n % 3)], 0, 0.07);
      }

      return {
        click(x, y) {
          const p = pn();
          if (!p || act || worn) return false;
          let best = null, bd = 99;
          for (const u of tufts) {
            if (u.state !== "fresh") continue;
            const d = Math.hypot(x - tx(u), y - (ty(u) + 2));
            if (d < bd && inBox(x, y, tx(u) - 8, ty(u) - 6, 16, 14)) { best = u; bd = d; }
          }
          if (!best) return false;
          env.momentFound();
          startSearch(best);
          return true;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          bugs = bugs.filter((b) => (b.t += dt) < b.life);
          if (worn) wornT += dt;
          const p = pn();
          if (!act || !p) return;
          hero.busy(2); p.busy(2);
          act.t += dt;
          const u = act.u;
          if (act.stage === "go") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; walk(tx(u) - 12); p.walkTo(clamp(tx(u) + 22, 2, env.LW - 26), false); }
            if (Math.abs(hero.x - (tx(u) - 12)) < 2.5) { act.stage = "sniff"; act.t = 0; hero.face(1); p.face(-1); }
          } else if (act.stage === "sniff") {
            if (!REDUCED && Math.floor(act.t * 6) % 2 === 0 && Math.random() < dt * 8) env.particles.push({ kind: "pix", x: tx(u) + env.rand(-4, 4), y: ty(u), vx: env.rand(-8, 8), vy: env.rand(-22, -10), g: 60, drag: 1, life: 0.4, max: 0.4, color: "L" });
            if (act.t > (REDUCED ? 0.1 : 1.1)) {
              act.stage = "reveal"; act.t = 0; u.state = "done"; searched++;
              if (act.n === 1) { bugs.push({ kind: "bug", x: tx(u), y: ty(u) + 1, t: 0, life: 3.4, dir: 1 }); p.say("?", 1.4); plink(sfx, BOX[2], 0, 0.06); }
              else if (act.n === 2) { bugs.push({ kind: "fly", x: tx(u), y: ty(u) - 2, t: 0, life: 3.6, dir: -1 }); p.say("?", 1.4); plink(sfx, BOX[3], 0, 0.06); }
              else {
                found = { x: tx(u), y: ty(u) - 4, t: 0 };
                plink(sfx, BOX[0]); plink(sfx, BOX[2], 0.12); plink(sfx, BOX[4], 0.24); plink(sfx, BOX[5], 0.36);
                burst(tx(u), ty(u) - 6, 12, { colors: ["Y", "W", "L"], min: 8, max: 26, up: 22 });
                hero.say("!", 1.6); hero.jump();
                banner("LUCKY!", "Y", 2.2);
              }
            }
          } else if (act.stage === "reveal") {
            if (act.n < 3) { if (act.t > 2.2) { act = null; hero.busy(0); p.busy(0); } }
            else if (act.t > 1.4) { act.stage = "carry"; act.t = 0; carry = true; found = null; }
          } else if (act.stage === "carry") {
            const gx = clamp(p.x - 20, 2, env.LW - 26);
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(gx, false); }
            p.face(-1);
            if (Math.abs(hero.x - gx) < 2.5) {
              act.stage = "give"; act.t = 0; hero.face(1); p.face(-1);
              carry = false; worn = true; wornT = 0;
              plink(sfx, BOX[4]); plink(sfx, BOX[5], 0.16);
              hearts(p.headX, p.y - 2, 4);
              p.say("♥", 2.2); hero.say("♥", 2.2);
              banner("FOR YOU ♥", "p", 2.4);
              after(0.3, () => { p.jump(); });
              after(1.1, () => { hero.jump(); });
              after(5, () => { hero.busy(0); p.busy(0); act = null; });
            }
          }
        },
        drawMid(ctx) {
          tufts.forEach((u, i) => {
            const shake = act && act.u === u && act.stage === "sniff" && !REDUCED ? (Math.floor(act.t * 14) % 2 ? 1 : -1) : 0;
            const sway = REDUCED || u.state !== "fresh" ? 0 : Math.round(Math.sin(t * 0.9 + i * 1.3) * 0.5);
            draw(ctx, TUFT, tx(u) - 3 + shake + sway, ty(u) - 4, u.state === "done" ? { swaps: { L: "G", G: "T" } } : undefined);
            if (u.state === "fresh" && !REDUCED && Math.floor(t * 1.4 + i * 0.7) % 7 === 0) dot(ctx, tx(u) + 4, ty(u) - 5, "Y");
          });
        },
        drawFront(ctx) {
          for (const b of bugs) {
            const k = b.t / b.life;
            if (b.kind === "bug") draw(ctx, LADYBUG, b.x + b.dir * Math.round(b.t * 9) - 2, b.y - 3);
            else draw(ctx, BUTTERFLY, b.x + b.dir * Math.round(b.t * 10) - 2, b.y - Math.round(b.t * 9 + Math.sin(b.t * 6) * 2) - (Math.floor(b.t * 8) % 2));
            if (k > 0.8 && Math.floor(b.t * 20) % 2) { /* blinks out */ }
          }
          if (found) draw(ctx, FOUR, found.x - 4, found.y - 3 - Math.round(Math.min(1, found.t) * 2));
          if (found) { found.t += 0.016; if (!REDUCED && Math.floor(t * 4) % 2) { dot(ctx, found.x - 7, found.y - 2, "Y"); dot(ctx, found.x + 7, found.y + 2, "W"); } }
          const p = pn();
          if (carry) {
            const m = hero.x + (hero.facing > 0 ? 14 : 9);
            draw(ctx, FOUR, m - 2, hero.y + 14);
          }
          if (worn && p) {
            // tucked behind the partner's ear, with a slow glint
            draw(ctx, FOUR, p.headX + (p.facing > 0 ? -9 : 2), p.y + 5);
            if (!REDUCED && Math.floor(wornT * 1.5) % 4 === 0) dot(ctx, p.headX + (p.facing > 0 ? -10 : 11), p.y + 4, "Y");
          }
        },
        next() {
          if (!pn() || act || worn) return null;
          const u = tufts.find((o) => o.state === "fresh");
          return u ? [tx(u), ty(u) + 2] : null;
        },
      };
    },
  };
})(window.HB);
