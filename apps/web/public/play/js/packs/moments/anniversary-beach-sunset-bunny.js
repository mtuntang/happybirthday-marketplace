/* ==========================================================================
   MOMENT: anniversary + beach-sunset + bunny   MESSAGE IN A BOTTLE
   A bottle bobs in the shallows. Tap it: a wave lays it on the wet sand, the bunny nudges it
   up the beach with its nose while its partner watches, and a second tap pops the cork. A
   scroll unrolls with the card's own message in it (the sender's words, from the spec).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const BOX = [587, 659, 740, 880, 988, 1175];
  const plink = (sfx, f, at = 0, vol = 0.1) =>
    sfx.play([{ freq: f, dur: 0.5, type: "sine", vol, at }, { freq: f * 2.01, dur: 0.2, type: "triangle", vol: vol * 0.3, at }]);

  // a corked bottle lying on its side, a rolled note inside: cork on the left, 12 x 5
  const BOTTLE = [
    "..KKKKKKKKK.",
    "KOOKCCCCCCCK",
    "KOOKCYWWYCCK",
    "KOOKCCCCCCCK",
    "..KKKKKKKKK.",
  ];
  const NOTE = [".KKKKK.", "KWYWWWK", "KWWWYWK", ".KKKKK."]; // the scroll as it leaves the neck
  const MOUTH_R = 14, MOUTH_L = 9, MOUTH_Y = 20; // the bunny's mouth, from its left edge and top

  /* what the scroll says: the card's message, cleaned to the font's glyphs, cut to a short read */
  function wrap(text, width, maxLines) {
    const clean = [...String(text).toUpperCase()].map((c) => (HB.font.glyphs[c] ? c : c === "\n" ? " " : /["“”;()]/.test(c) ? "" : " ")).join("").replace(/\s+/g, " ").trim();
    const words = clean.split(" "), lines = [];
    let cur = "", cut = false;
    for (let i = 0; i < words.length; i++) {
      const w = words[i].slice(0, width);
      if ((cur ? cur.length + 1 : 0) + w.length <= width) cur = cur ? cur + " " + w : w;
      else {
        lines.push(cur);
        if (lines.length === maxLines) { cut = true; cur = ""; break; }
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    if (cut) { let l = lines[maxLines - 1].replace(/[ ,.]+$/, ""); while (l.length > width - 3 && l.includes(" ")) l = l.slice(0, l.lastIndexOf(" ")).replace(/[ ,.]+$/, ""); lines[maxLines - 1] = l + "..."; }
    return lines.slice(0, maxLines);
  }

  HB.packs.moments["anniversary/beach-sunset/bunny"] = {
    id: "message-in-a-bottle",
    hint: "Psst... tap the bottle in the water",
    create(env) {
      const { REDUCED, draw, dot, inBox, burst, sfx, hearts, banner, FEET, clamp } = env;
      const hero = env.hero;
      const pn = () => (env.partner && env.partner.present ? env.partner : null);
      const timers = [];
      const after = (s, fn) => timers.push({ s, fn });
      const cx = () => Math.round(env.LW * 0.5);
      let t = 0, phase = "idle", resend = 0, washT = 0, push = 0, openT = -1, cork = null, shown = false;

      const bx0 = () => cx() - 24;           // where the bottle bobs, and washes up
      const WATER_Y = 86, SHORE_Y = 96;
      const heroStart = () => bx0() - 17;    // the bunny stands here, nose at the bottle's cork
      const heroEnd = () => cx() - 9;
      const partSpot = () => cx() + 30;
      const near = (a, x) => Math.abs(a.x - x) < 2.5;
      const mouth = (a) => ({ x: a.x + (a.facing > 0 ? MOUTH_R : MOUTH_L), y: a.y + MOUTH_Y });

      // the message, once: params.msg, else the occasion's own card copy
      const msg = (HB.params && HB.params.msg) || HB.pack.occasion.copy.cardMessage(HB.pack.character);
      const sender = HB.params && HB.params.from ? `WITH LOVE, ${HB.params.from}` : HB.pack.occasion.copy.cardFrom(HB.pack.character);
      let lines = null, fromLine = "";
      const layout = () => {
        const n = clamp(Math.floor((env.LW - 36) / 4), 18, 30);
        lines = wrap(msg, n, 4);
        const f = wrap(sender, n, 1);
        fromLine = f[0] || "";
        return n;
      };
      let N = layout();
      const panel = () => {
        const w = Math.max(...lines.concat([fromLine]).map((l) => l.length)) * 4 + 8;
        const h = 6 + lines.length * 8 + 9 + 4;
        return { w, h, x: Math.round((env.LW - w) / 2), y: 8 };
      };

      // where the bottle is now (its top-left)
      function pos() {
        if (phase === "idle") return { x: bx0() + 8 - 6, y: WATER_Y - 2 + (REDUCED ? 0 : Math.round(Math.sin(t * 1.4) * 1.2)) };
        if (phase === "wash") { const k = clamp(washT / 2.2, 0, 1), e = k * k * (3 - 2 * k); return { x: bx0() + 2 - Math.round(6 * e), y: Math.round(WATER_Y - 2 + (SHORE_Y - WATER_Y) * e) }; }
        if (phase === "wait" || phase === "go") return { x: bx0() - 4, y: SHORE_Y };
        if (phase === "push") { const m = mouth(hero); return { x: m.x + 1, y: Math.round(SHORE_Y + (m.y - 2 - SHORE_Y) * clamp(push, 0, 1)) }; }
        const m = { x: heroEnd() + MOUTH_R, y: mouth({ x: heroEnd(), y: FEET - 23 }).y };
        return { x: m.x + 1, y: m.y - 2 };
      }

      function open() {
        phase = "open"; openT = 0; shown = true;
        const b = pos();
        cork = { x: b.x + 1, y: b.y + 1, vx: -14, vy: -70, t: 0 };
        sfx.play([{ freq: 520, dur: 0.07, type: "square", vol: 0.06, slide: 700 }, { noise: true, freq: 1200, dur: 0.1, vol: 0.06, q: 0.8 }]);
        plink(sfx, BOX[3], 0.25); plink(sfx, BOX[5], 0.45, 0.08);
        burst(b.x + 2, b.y, 8, { colors: ["W", "Y", "p"], min: 8, max: 22, up: 18 });
        banner("MESSAGE FOR YOU", "p", 2.6);
        env.momentFound();
        hero.say("!", 1.4); hero.jump();
        const p = pn(); if (p) { p.say("♥", 2.2); after(0.5, () => p.jump()); }
      }

      return {
        layout() { N = layout(); },
        click(x, y) {
          const p = pn();
          if (!p) return false;
          const b = pos();
          if (phase === "idle") {
            if (!inBox(x, y, b.x - 3, b.y - 3, 18, 11)) return false;
            phase = "wash"; washT = 0;
            hero.busy(90); p.busy(90);
            hero.walkTo(heroStart(), false); p.walkTo(partSpot(), false);
            sfx.play([{ noise: true, freq: 500, dur: 1.2, vol: 0.08, q: 0.4 }]);
            plink(sfx, BOX[1], 0.2, 0.06);
            return true;
          }
          if (phase === "ready") {
            if (!inBox(x, y, b.x - 3, b.y - 6, 18, 14)) return false;
            open();
            return true;
          }
          if (phase === "open" && shown) {
            const q = panel();
            if (inBox(x, y, q.x, q.y, q.w, q.h) || inBox(x, y, b.x - 3, b.y - 6, 18, 14)) { phase = "ready"; shown = false; openT = -1; plink(sfx, BOX[2], 0, 0.06); return true; }
          }
          return false;
        },
        update(dt) {
          t += dt;
          for (let i = timers.length - 1; i >= 0; i--) { timers[i].s -= dt; if (timers[i].s <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
          if (openT >= 0) openT += dt;
          if (cork) { cork.t += dt; cork.vy += 200 * dt; cork.x += cork.vx * dt; cork.y += cork.vy * dt; if (cork.t > 1.2) cork = null; }
          const p = pn();
          if (!p || phase === "idle") return;
          if (phase !== "ready" && phase !== "open") { hero.busy(2); p.busy(2); } else if (phase === "open") { hero.busy(2); p.busy(2); } else { hero.busy(1); p.busy(1); }
          if (phase === "wash") {
            washT += dt * (REDUCED ? 6 : 1);
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroStart(), false); p.walkTo(partSpot(), false); }
            if (washT >= 2.2) { phase = "go"; plink(sfx, BOX[2], 0, 0.06); burst(bx0() - 4, SHORE_Y, 8, { colors: ["W", "C"], min: 6, max: 18, up: 8 }); }
          } else if (phase === "go") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroStart(), false); p.walkTo(partSpot(), false); }
            p.face(-1);
            if (near(hero, heroStart()) && near(p, partSpot())) {
              phase = "push"; push = 0; hero.face(1); p.face(-1); p.say("?", 1.4);
              hero.walkTo(heroEnd(), false);
            }
          } else if (phase === "push") {
            if (hero.state !== "jump" && (resend -= dt) <= 0) { resend = 0.3; hero.walkTo(heroEnd(), false); }
            hero.face(1); p.face(-1);
            push = clamp((hero.x - heroStart()) / (heroEnd() - heroStart()), 0, 1);
            if (!REDUCED && Math.floor(t * 6) % 3 === 0 && Math.random() < dt * 6) env.particles.push({ kind: "pix", x: hero.x + 6, y: FEET, vx: env.rand(-10, -2), vy: env.rand(-18, -8), g: 70, drag: 1, life: 0.4, max: 0.4, color: "g" });
            if (near(hero, heroEnd())) {
              phase = "ready"; plink(sfx, BOX[4], 0, 0.07); hearts(hero.headX, hero.y - 2, 2);
              hero.say("♥", 1.4);
              after(0.4, () => { env.floatText("TAP THE BOTTLE", pos().x + 6, pos().y - 12, "Y"); });
            }
          } else if (phase === "ready") {
            hero.face(1); p.face(-1);
          }
        },
        drawMid(ctx) {
          // while it floats or washes in, the bottle is part of the sea: behind the characters
          if (phase === "idle" || phase === "wash") {
            const b = pos();
            draw(ctx, BOTTLE, b.x, b.y);
            if (phase === "idle") {
              const f = REDUCED ? 0.1 : (t % 2.4);
              if (f < 0.5) { dot(ctx, b.x + 12, b.y - 1, f < 0.25 ? "W" : "Y"); dot(ctx, b.x + 11, b.y - 1, "W"); }
              if (!REDUCED) for (let i = 0; i < 4; i++) dot(ctx, b.x + 1 + i * 3, b.y + 5 + (Math.floor(t * 2 + i) % 2), "C");
            } else {
              const k = washT / 2.2;
              for (let i = 0; i < 6; i++) dot(ctx, bx0() - 8 + i * 4, Math.round(WATER_Y + (SHORE_Y - WATER_Y) * k) + 6 + (i % 2), i % 2 ? "W" : "C");
            }
          } else {
            const b = pos();
            if (phase !== "push") draw(ctx, BOTTLE, b.x, b.y);
          }
        },
        drawFront(ctx) {
          if (phase === "push") { const b = pos(); draw(ctx, BOTTLE, b.x, b.y); }
          if (cork) draw(ctx, ["KOK", "KOK"], Math.round(cork.x), Math.round(cork.y));
          if (phase === "open" && openT >= 0) {
            const q = panel(), b = pos();
            const k = clamp((openT - 0.5) / (REDUCED ? 0.05 : 1.1), 0, 1);
            // the scroll leaves the neck first, then unrolls into the card from the top
            if (openT < 0.5) { const u = openT / 0.5; draw(ctx, NOTE, b.x + 2, Math.round(b.y - 4 - u * 18 - Math.sin(u * 3.14) * 4)); return; }
            const hh = Math.max(3, Math.round(q.h * k));
            ctx.fillStyle = HB.PALETTE.K; ctx.fillRect(q.x - 1, q.y - 1, q.w + 2, hh + 2);
            ctx.fillStyle = HB.PALETTE.W; ctx.fillRect(q.x, q.y, q.w, hh);
            ctx.fillStyle = HB.PALETTE.Y; ctx.fillRect(q.x, q.y + hh - 2 > q.y ? q.y + hh - 2 : q.y, q.w, 1);
            if (k >= 1) {
              ctx.save(); ctx.beginPath(); ctx.rect(q.x, q.y, q.w, q.h); ctx.clip();
              lines.forEach((l, i) => HB.font.text(ctx, l, q.x + 4, q.y + 5 + i * 8, { color: "K", outline: null }));
              HB.font.text(ctx, fromLine, q.x + q.w - 4, q.y + 5 + lines.length * 8 + 2, { color: "m", outline: null, align: "right" });
              ctx.restore();
              draw(ctx, ["K.K", "KKK", ".K."], q.x + 3, q.y + q.h - 3); // (no glyph for the seal: a tiny heart-ish stamp)
            }
          }
        },
        next() {
          if (!pn()) return null;
          const b = pos();
          if (phase === "idle" || phase === "ready") return [b.x + 6, b.y + 2];
          if (phase === "open" && shown) { const q = panel(); return [q.x + q.w / 2, q.y + q.h / 2]; }
          return null;
        },
      };
    },
  };
})(window.HB);
