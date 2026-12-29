/* ==========================================================================
   MOMENT: anniversary + moon + pup   OUR STARS
   A telescope points at the sky. Tap it: the pups take a look, and an enormous eye looks back (the
   joke; it is one of the aliens at the other end). It says sorry and ducks. Then the stars come out
   one by one and draw two pups, nose to nose, with a heart between them. Hushed: a music box only.
   Hooks: docs/architecture.md, "Combos". Shared parts: HB.moonKit (sceneries/moon.js).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const SCOPE = [
    "........KKK",
    "......KKYOK",
    "....KKYYOK.",
    "..KKYYOKK..",
    "KKgYOKK....",
    "KgKKK......",
    ".K.KWK.....",
    "...KWK.....",
    "..KWKWK....",
    ".KWK.KWK...",
    ".KK...KK...",
  ];
  const HEART = [[0, 4], [-3, 0], [-6, 2], [-5, 6], [0, 11], [5, 6], [6, 2], [3, 0]];

  HB.packs.moments["anniversary/moon/pup"] = {
    id: "our-stars",
    hint: "Psst... somebody left a telescope out",
    create(env) {
      const { REDUCED, draw, dot, inBox, floatText, hearts, state, FEET, sfx } = env;
      const { BOX, plink } = HB.anniversaryKit(env);
      const { aliens, earth } = HB.packs.sceneries.moon.stage;
      const LENS = 17, tx = () => (env.LW < 200 ? 36 : 66); // on a phone the milkshake stands in the middle
      let lens = null, drawn = -1, blink = 0;
      const kit = HB.moonKit(env, () => { lens = null; drawn = -1; });
      const { pn, after, play } = kit;
      const eye = () => ({ x: tx() + 2, y: 44 - env.SKY * 0.2 });
      /* The pup's own outline, as cells in the order a hand would draw them. The other pup is its mirror image. */
      const { sprites, anchors, height } = HB.pack.character, full = new Set(), WIDE = env.hero.width;
      for (const [grid, dx, dy] of [[sprites.tail[0], anchors.tail.x, anchors.tail.y], [sprites.body, 0, 0], [sprites.legs.stand, 0, anchors.legs.y]])
        grid.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") full.add(`${x + dx},${y + dy}`); }));
      const angle = ([x, y]) => Math.atan2(y - height / 2, x - WIDE / 2);
      const PUP = [...full].map((c) => c.split(",").map(Number)).filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !full.has(`${x + a},${y + b}`))).sort((a, b) => angle(a) - angle(b));
      const total = 24;
      // where the picture hangs, and how big: left of the Earth, or above it on a tall phone
      const at = () => {
        const phone = env.LW < 200, tall = env.SKY > 74;
        if (phone && !tall) return { x: 42, y: Math.round(12 - env.SKY * 0.6), k: 1 };
        return phone ? { x: 80, y: 14 - env.SKY, k: 2 } : { x: 62, y: Math.round(14 - env.SKY * 0.6), k: 2 };
      };

      function look() {
        plink(sfx, BOX[0]);
        play(0.6, (u) => { lens = { r: Math.round(LENS * u), eye: false }; }, () => after(0.6, () => {
          lens.eye = true; blink = state.t;
          sfx.play([{ freq: 200, dur: 0.3, type: "sine", vol: 0.1, slide: 120 }]);
          env.hero.jump(); env.hero.say("!", 1);
          after(1.9, () => {
            aliens[0].hi = 2.4;
            floatText("OH! SORRY!", Math.max(30, aliens[0].x), aliens[0].y - 20, "W");
            after(0.7, () => play(0.4, (u) => { lens = { r: Math.round(LENS * (1 - u)), eye: true }; }, () => { lens = null; after(0.5, stars); }));
          });
        }));
      }
      function stars() {
        drawn = 0;
        for (let i = 0; i < total; i++) after(REDUCED ? 0 : i * 0.16, () => { drawn = i + 1; if (i % 2 === 0) plink(sfx, BOX[(i / 2) % BOX.length], 0, 0.06); });
        after(REDUCED ? 0.6 : total * 0.16 + 0.4, () => {
          [0, 2, 4, 5].forEach((n, i) => plink(sfx, BOX[n], i * 0.12));
          env.hero.say("♥", 2.6); after(0.5, () => pn()?.say("♥", 2.4));
          hearts(tx(), FEET - 26, 4);
          floatText("THAT'S US", at().x, at().y + height * at().k + 6, "Y", { vy: 3 });
          earth.smile = 4;
          after(5, kit.end);
        });
      }

      return {
        click(x, y) {
          if (kit.acting || !pn() || !inBox(x, y, tx() - 7, FEET - 11, 15, 16)) return false;
          kit.begin([tx() - 30, tx() + 8], look);
          return true;
        },
        update: kit.tick,
        drawBack(ctx) {
          if (drawn < 0) return;
          const { x: mid, y: top, k } = at(), shown = drawn / total;
          const star = (x, y, c, n) => { dot(ctx, x, y, c); if (REDUCED || (n + Math.floor(env.beat(2, 4))) % 4) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(ctx, x + a, y + b, c); };
          for (const side of [-1, 1]) {
            const px = (x) => mid + side * ((WIDE - x) * k + 1);
            if (shown > 0.75) { ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = env.P[side < 0 ? "O" : "S"]; for (const c of full) { const [x, y] = c.split(","); ctx.fillRect(px(+x) - (side < 0 ? 0 : k - 1), top + y * k, k, k); } ctx.restore(); }
            PUP.slice(0, Math.ceil(PUP.length * Math.min(1, shown * 1.3))).forEach(([x, y], n) => { if (n % 7 === 0) star(px(x), top + y * k, "W", n); else dot(ctx, px(x), top + y * k, "S"); });
            if (shown > 0.75) star(px(anchors.head?.x ?? 16), top + 5 * k, "Y", side);
          }
          if (shown > 0.8) HEART.forEach(([x, y], n) => {
            const [x1, y1] = HEART[(n + 1) % HEART.length];
            for (let q = 0; q < 6; q++) dot(ctx, mid + x + ((x1 - x) * q) / 6, top - 12 + y + ((y1 - y) * q) / 6, "p");
          });
        },
        drawMid(ctx) { draw(ctx, SCOPE, tx() - 5, FEET - 9); if (!kit.acting && pn()) kit.glint(ctx, tx() + 6, FEET - 11); },
        drawFront(ctx) {
          if (!lens || lens.r < 2) return;
          const { x: cx, y: cy } = eye(), r = lens.r, shut = lens.eye && !REDUCED && (state.t - blink) % 0.9 > 0.75;
          for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
            const d = Math.hypot(x, y);
            if (d > r + 0.4) continue;
            let c = d > r - 1 ? "K" : d > r - 3 ? "Y" : lens.eye ? "G" : (x * 31 + y * 17) % 43 === 0 ? "W" : "K";
            if (lens.eye && d <= r - 3) {
              const lid = shut ? Math.abs(y) < 1 : Math.hypot(x / 1.25, y) < 9;
              if (lid) c = shut ? "K" : Math.hypot(x / 1.25, y) > 8 ? "K" : Math.hypot(x, y) < 5 ? (x < -1 && y < -1 && x > -4 && y > -4 ? "W" : "K") : Math.hypot(x, y) < 6.5 ? "p" : "W";
            }
            dot(ctx, cx + x, cy + y, c);
          }
          for (let k = 0; k < 6; k++) dot(ctx, cx + 1 + (k & 1), cy + r + 3 + k * 3, "W");
        },
        next() { return kit.acting || !pn() ? null : [tx(), FEET - 1]; },
      };
    },
  };
})(window.HB);
