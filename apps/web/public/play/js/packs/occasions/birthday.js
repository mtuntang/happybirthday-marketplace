/* ==========================================================================
   OCCASION PACK: birthday
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The engine keeps the shared mechanics (presents,
   candles, the flyby); this pack dresses them and OWNS ITS GOALS.
   Copy that names the character takes it as `c` (see the character pack).

   GOALS
     goals: [ids]  the order of the goals sheet. Each id is an engine goal
       (wish, pop, pet, gifts, fw, topgun), "trick" (the character's signature
       goal, see the character pack) or a key of `games`. Exactly one "trick",
       no id twice, no game left out. A bad list throws at boot (packs.js).
       Copy for the engine goals is `copy.goals(c, n)`; `n` holds the counts.
     games: { <id>: { goal: (c, n) => ({ name, desc }), create(env) => Game } }
       optional: a mini game only this occasion has. `create` runs once per
       card, like a scenery's, and returns a Game:
         { layout?(), update?(dt), drawBack?/drawMid?/drawFront?(ctx, t),
           click?(x, y) -> true when the tap was taken, next() -> [x, y] | null }
       `next()` is the world point to tap to progress the goal, null when it is
       done or waiting. The tests tap it. A game ends by calling env.unlock(id).
       `env` is the scenery's env plus: unlock(id), say(text), hearts(x, y, n),
       banner(text), FEET, TARGET, table, centerpiece, and hero { x, y, headX,
       facing, width, walkTo(x, run), jump(), say(text), face(dir), busy(seconds) }, and the
       combo members: on(name, fn), ground, partner, intent, momentFound().
       See docs/architecture.md ("Combos").

   COMBO DATA (all optional; absent = the engine's own behaviour)
     intent: { tone: "loud" | "cozy" | "hushed", pace: number }
       What this occasion feels like. `pace` (default 1, above 0, at most 3) scales only the
       ambient spawn rates: how many balloons float up and how often they come back, and how
       often the automatic sparkles go off. Read by packs as env.intent. Absent = { loud, 1 }.
     partner: true
       Adds a second animal of the character's species (the character pack's `partnerCoat`
       and `voice.partner` dress it). It walks in from the left edge once the title screen is
       gone, stays near the hero and faces it when idle. Packs see it as env.partner.
     partnerHat: { sprite, anchor }
       The hat the partner wears; anchor is one of the character's anchors. Absent = none.
     The scenery's `material` is described in meadow.js, the per-combo moment files in
     js/packs/moments/birthday-meadow-pup.js. A pack subscribes to the engine's events with
     env.on(name, fn): step, land, candleOut, giftOpen, flyby, pet, tap, idle, drop.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // a slice for the reward print
  const SLICE = [
    "....KKKK...",
    "..KKRRmKK..",
    ".KWWKKKWWK.",
    "KpppWWWWWWK",
    "KKpppppppKK",
    "KYKKKKKKKYK",
    "KYYYYYYYYOK",
    "KpppppppppK",
    "KYYYYYYYYOK",
    ".KKKKKKKKK.",
  ];

  const HAT = [
    "..WY..",
    "..YY..",
    "..KK..",
    ".KpCK.",
    ".KCpK.",
    "KppCpK",
    "KpCppK",
    "KKKKKK",
  ];
  const CROWN = [
    "K..KK..K",
    "KYKYYKYK",
    "KYYYYYYK",
    "KYRYYCYK",
    "KOOOOOOK",
    "KKKKKKKK",
  ];
  /* candle: 'a' stripe colour is swapped per candle */
  const CANDLE = ["aW", "Wa", "aW", "Wa", "aW", "Wa"];
  /* 4-wide flame centred over a 2-wide candle; 3 flicker frames */
  const FLAME = [
    [".Y..", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YW.", "YWWY", "OYWO", ".OO."],
  ];

  /* Strawberry shortcake. Each wedge has a berry in the cream layer.
     The icing drips overlap the sponge. Light comes from the left. */
  function buildCake() {
    const rows = [
      "W".repeat(32),
      "WpWWSWWYWWpWWWGWWpWWYWWWSWWpWWWW",
      "W".repeat(32),
      "p".repeat(32),
      "mpWppppmpWppppmpWppppmpWppppmpWp",
      "YppmppmYppmppmYppmppmYppmppmYppm",
      "YpmYpmYYpmYpmYYpmYpmYYpmYpmYYpmY",
      "YYYYpYYYYYYpYYYYYYpYYYYYYpYYYYYY",
      "Y".repeat(32),
      "O".repeat(32),
      "W".repeat(32),
      "WWGGGLWW".repeat(4),
      "WRRRRRmW".repeat(4),
      "WRWRYRmW".repeat(4),
      "WWRRRmWW".repeat(4),
      "WWWmmWWW".repeat(4),
      "m".repeat(32),
      "Y".repeat(32),
      "Y".repeat(32),
      "O".repeat(32),
      "pWWp".repeat(8),
    ];
    const shade = { Y: "O", W: "g", R: "m", p: "m", O: "R", m: "P" };
    const body = rows.map((row) => "K" + row.slice(0, -3) + row.slice(-3).replace(/./g, ch => shade[ch] || ch) + "K");
    const rim = "." + "K".repeat(32) + ".";
    return [rim, ...body, rim];
  }
  const CAKE = buildCake();
  const PLATE = ["K" + "W".repeat(34) + "K", ".K" + "g".repeat(32) + "K."];
  /* F-14 Tomcat, side view facing RIGHT (40x15): twin canted tails (the far
     one in lilac shadow), long radome nose, two-seat canopy, intake ramp,
     swept wing, twin nozzles at (0-2, 8-9). Pink tail flash for the party. */
  const F14 = [
    "....KK..................................",
    "....KmK.................................",
    "..KKKmmK................................",
    "..KDKmmmK...............................",
    "..KDKgmggK..............................",
    "..KDDKgggK...................KKKK.......",
    "..KDDKggggKKKKKKKKKKKKKKKKKKKCCWWK......",
    "KKKKKKgggggggggggggggggggggKSCCCWCKK....",
    "YOOKgggggggggggggggggggggggggggggggggKK.",
    "YOOKDDDggggggKKKKKKgggggggggggggggggggKK",
    "KKKKDDDDDDDDDKgggDKDDDDDDDDDDDDDDDDDKKK.",
    "...KKKDDKKKKDKDDDDKKKKKKKKKKKKKKKKKKK...",
    "......KK..KDDDDDDDDDKKK.................",
    "..........KKDDDDDKKK....................",
    "...........KKKKKK.......................",
  ];

  /* PINATA: a five-point star (21 x 21) drawn from a polygon at load, banded in
     pink, butter and rose, with a cream highlight on its lit edge. */
  function buildPinata() {
    const N = 21, cx = 10, cy = 10.9, R = 10.4, r = 5.6, pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R;
      pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
    }
    const inside = (x, y) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const fill = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => inside(x + 0.5, y + 0.5)));
    const at = (x, y) => y >= 0 && y < N && x >= 0 && x < N && fill[y][x];
    const bands = ["p", "Y", "m", "Y"];
    return Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => {
      if (!fill[y][x]) return ".";
      if (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)) return "K";
      if (!at(x - 2, y - 1) || !at(x - 1, y - 2)) return "W"; // lit edge, top-left
      return bands[Math.floor(y / 2) % bands.length];
    }).join(""));
  }
  const PINATA = buildPinata();
  /* sweets: a gumdrop and a lollipop, 'a' swapped per piece */
  const CANDY = [".KKK.", "KWaaK", "KaaaK", ".KKK."];
  const LOLLY = [".KKK.", "KaWaK", "KaaaK", ".KKK.", "..O..", "..O.."];
  const PINATA_STYLES = {
    grass: { colors: ["p", "S", "G", "Y", "m", "L"] },
    rooftop: { colors: ["p", "S", "G", "Y", "m", "L"] },
    sand: { swaps: { p: "O", m: "R", Y: "Y" }, colors: ["O", "R", "Y", "S"] },
    snow: { swaps: { p: "C", m: "B", Y: "S" }, colors: ["W", "C", "S", "D"] },
    moondust: { colors: ["p", "S", "G", "Y", "m", "L"], carrier: "saucer" }, // nothing to tie a rope to up here: this scenery sprite holds it
  };

  /* The pinata's sounds, as data for env.sfx.play: [{ freq, dur, type, vol, slide, at }]. */
  const WHACK = [{ freq: 220, dur: 0.07, slide: -120, vol: 0.9, type: "triangle" }, { freq: 1300, dur: 0.04, slide: -600, vol: 0.4, at: 0.02 }];
  const DROP = [{ freq: 900, dur: 0.35, slide: -650, vol: 0.3, type: "triangle" }, { freq: 120, dur: 0.1, slide: -50, vol: 0.5, at: 0.34, type: "triangle" }];
  const CANDY_RAIN = [1318, 1568, 1760, 2093, 2349, 2637].map((freq, i) => ({ freq, dur: 0.09, vol: 0.3, type: "triangle", at: i * 0.045 }));

  /* PINATA BASH: tap the sky three times in a row and a pinata drops in on a
     rope; whack it open and the sweets rain down for the party to eat. It adds
     nothing to the scene until the third tap, so the original party looks and
     plays exactly as before. */
  const WHACKS = 6;
  const CRACKS = [[[8, 7], [9, 8], [9, 9]], [[12, 12], [11, 13], [10, 13]], [[6, 12], [7, 12], [7, 13]], [[10, 4], [10, 5], [11, 5]], [[4, 9], [5, 9], [5, 10]], [[13, 8], [14, 8], [14, 9]]];
  const pinataGame = {
    goal: (c, n) => ({ name: "PINATA BASH", desc: "Tap the sky three times, then whack the pinata open" }),
    create(env) {
      const { state, REDUCED, GROUND, FEET, hero, burst, floatText, say, unlock, sfx, hearts, particles, rand, pick, inBox, draw, dot } = env;
      const style = HB.forGround(PINATA_STYLES, env.ground.material.id, "birthday.js PINATA_STYLES");
      const IDLE = 0, DROPPING = 1, HANGING = 2, DONE = 3;
      let phase = IDLE, taps = 0, lastTap = -99, hits = 0;
      let cx = 100;                                  // where it hangs
      const pin = { y: 0, vy: 0, sx: 0, svx: 0, stick: 0, side: 1 };
      const candies = [], carrier = style.carrier && HB.packs.sceneries[HB.spec.scenery].sprites[style.carrier];
      let leave = 0;                                 // how far the carrier has flown off
      const top = () => -env.SKY - 2;                 // the rope is tied off screen
      const rest = () => 24;                          // the pinata's top edge when it hangs
      const carryUp = 12;                             // the rope's length under a carrier
      const px = () => cx + pin.sx;
      const box = () => ({ x: px() - 11, y: pin.y - 2, w: 23, h: 25 });

      function whack() {
        hits++;
        pin.side = -pin.side;
        pin.stick = REDUCED ? 0.18 : 0.26;
        if (!REDUCED) pin.svx += pin.side * -70;
        sfx.click(); sfx.play(WHACK);
        floatText(pick(["BONK!", "WHACK!", "THWACK!", "POW!", "BAM!"]), px(), pin.y - 6, pick(["Y", "p", "W"]));
        burst(px() + pin.side * 8, pin.y + 10, 7, { angle: pin.side > 0 ? 0 : Math.PI, spread: 1, min: 20, max: 45, up: 10, colors: style.colors });
        if (hero.state === "idle") say(pick(["GO GO!", "HIT IT!", "AGAIN!"]), 0.9);
        if (hits >= WHACKS) split();
      }

      function split() {
        phase = DONE;
        sfx.unwrap(); sfx.pop(); sfx.play(CANDY_RAIN);
        const x = px(), y = pin.y + 10;
        burst(x, y, 50, { min: 25, max: 85, up: 35 });
        for (let i = 0; i < 18; i++) {
          candies.push({
            x: x + rand(-6, 6), y: y + rand(-4, 4), vx: rand(-55, 55), vy: rand(-110, -40),
            floor: FEET - 3 + Math.floor(rand(-1, 4)), kind: i % 5 === 4 ? "lolly" : "candy", color: pick(style.colors),
            landed: false, bounced: false, age: 0,
          });
        }
        if (hero.state === "idle") { say("CANDY!", 1.2); hero.jump(); }
        unlock("pinata");
      }

      // what a test can see of the game
      HB.packs.occasions.birthday.peek = () => ({ phase: ["idle", "dropping", "hanging", "done"][phase], hits, taps, candies: candies.length });

      return {
        layout() { cx = Math.round(env.LW * 0.52); },

        update(dt) {
          if (phase === DONE && leave < 200) leave += (REDUCED ? 400 : 12 + leave * 2.5) * dt;
          if (phase === DROPPING) {
            if (REDUCED) { pin.y = rest(); phase = HANGING; }
            else {
              pin.vy += (rest() - pin.y) * 90 * dt - pin.vy * 5 * dt;     // a spring: it overshoots and bobs
              pin.y += pin.vy * dt;
              if (Math.abs(pin.y - rest()) < 0.4 && Math.abs(pin.vy) < 6) { pin.y = rest(); phase = HANGING; }
            }
          }
          if (phase === DROPPING || phase === HANGING) {
            if (!REDUCED) {
              pin.svx += -pin.sx * 60 * dt - pin.svx * 2.2 * dt;
              pin.sx += pin.svx * dt;
            }
            pin.stick = Math.max(0, pin.stick - dt);
          }

          for (let i = candies.length - 1; i >= 0; i--) {
            const c = candies[i];
            c.age += dt;
            if (!c.landed) {
              c.vy += 230 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
              if (c.x < 2 || c.x > env.LW - 9) { c.vx *= -0.5; c.x = env.clamp(c.x, 2, env.LW - 9); }
              if (c.y >= c.floor) {
                c.y = c.floor;
                if (!c.bounced) { c.bounced = true; c.vy *= -0.35; c.vx *= 0.5; } else { c.landed = true; c.vx = c.vy = 0; }
              }
            } else if (c.age > 40) candies.splice(i, 1);
          }
          // the character trots over to eat what has landed
          if (phase === DONE && candies.length && hero.state === "idle") {
            const c = candies.filter((k) => k.landed).sort((a, b) => Math.abs(a.x - hero.x) - Math.abs(b.x - hero.x))[0];
            if (c && Math.abs(c.x - (hero.x + hero.width / 2)) > 4) hero.walkTo(c.x - hero.width / 2, true);
          }
          if (phase === DONE) {
            for (let i = candies.length - 1; i >= 0; i--) {
              const c = candies[i];
              if (c.landed && Math.abs(c.x + 2 - (hero.x + hero.width / 2)) < 7 && hero.state !== "sleep") {
                candies.splice(i, 1);
                sfx.chomp();
                particles.push({ kind: "pix", x: c.x + 2, y: c.y, vx: rand(-12, 12), vy: -22, g: 120, drag: 0, life: 0.5, max: 0.5, color: c.color });
                if (Math.random() < 0.3) say(pick(["YUM!", "MMM!", "SWEET!"]), 0.8);
                if (!candies.length) hearts(hero.headX, hero.y - 4, 3);
              }
            }
          }
        },

        drawFront(ctx) {
          const deck = pin.y - carryUp;
          if (carrier && phase !== IDLE && leave < 200) draw(ctx, carrier, cx - (carrier[0].length >> 1) + leave * 0.6, deck - carrier.length - leave);
          if (phase === DROPPING || phase === HANGING) {
            const x = px(), ay = carrier ? deck : top(), ty = pin.y + 2;
            const n = Math.max(2, Math.round(ty - ay));
            for (let i = 0; i <= n; i++) dot(ctx, cx + (x - cx) * (i / n), ay + (ty - ay) * (i / n), i % 2 ? "O" : "Y");
            draw(ctx, PINATA, x - 10, pin.y, style);
            for (let k = 0; k < Math.min(hits, CRACKS.length); k++) for (const [cxk, cyk] of CRACKS[k]) dot(ctx, x - 10 + cxk, pin.y + cyk, "K");
            if (pin.stick > 0) {
              // a stick swings in from the side the hit came from: wind-up, then contact
              const k = 1 - pin.stick / (REDUCED ? 0.18 : 0.26), side = -pin.side, wind = k < 0.5;
              const hx = x + side * (wind ? 25 : 23), hy = pin.y + (wind ? 16 : 8);
              const tx = x + side * (wind ? 15 : 8), ty2 = pin.y + (wind ? -2 : 11);
              const len = 14, pts = Array.from({ length: len + 1 }, (_, i) => [Math.round(hx + (tx - hx) * (i / len)), Math.round(hy + (ty2 - hy) * (i / len)), i]);
              for (const [sx, sy] of pts) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) dot(ctx, sx + ox, sy + oy, "K");
              for (const [sx, sy, i] of pts) dot(ctx, sx, sy, i < 4 ? "R" : i % 4 < 2 ? "Y" : "O");
            }
          }
          for (const c of candies) draw(ctx, c.kind === "lolly" ? LOLLY : CANDY, c.x, c.kind === "lolly" ? c.y - 3 : c.y, { swaps: { a: c.color } });
        },

        click(x, y) {
          if (phase === HANGING || phase === DROPPING) {
            const b = box();
            if (phase === HANGING && inBox(x, y, b.x, b.y, b.w, b.h)) { whack(); return true; }
            return false;
          }
          if (phase !== IDLE || y >= GROUND - 40) return false;
          // a sky tap: counted, and still a sparkle. Three in a row (3 s apart at most) bring the pinata
          taps = state.t - lastTap > 3 ? 1 : taps + 1;
          lastTap = state.t;
          if (taps === 2) floatText("WHAT'S THAT?", x, Math.max(y, 12), "W");
          if (taps >= 3) {
            phase = DROPPING;
            pin.y = REDUCED ? rest() : top() - 26; pin.vy = 0;
            sfx.twinkle(); sfx.play(DROP);
            floatText("PINATA!", cx, 18, "Y");
            if (hero.state === "idle") say("!", 1);
          }
          return false;
        },

        progress: () => [phase === DONE ? 3 + WHACKS : Math.min(taps, 3) + hits, 3 + WHACKS], // three sky taps, then the whacks
        next() {
          if (phase === IDLE) return [Math.round(env.LW * 0.56) + taps * 6, 10];
          if (phase === HANGING) return [px(), pin.y + 11];
          return null;
        },
      };
    },
  };

  const up = (s) => s.toUpperCase();

  const JET = {
    sprite: F14, w: 40, h: 15,
    tow: { y: 9, bannerY: 4, rope: "D" },
    nozzle: { y: 8 },
    trail: ["p", "C", "Y", "L", "D"],
    flame: ["W", "Y", "O", "O", "R"],
    banner: { edge: "K", fill: "W", trim: "p", ink: "m" },
    // the pass: a roar swept from `from` to `to` Hz, and one falling note (see sfx.flyer)
    sound: {
      noise: { from: 2400, to: 350, q: 0.7, peak: 0.5 },
      tone: { freq: 1500, type: "sawtooth", vol: 0.035, slide: -1100 },
    },
    words: {
      goal: { name: "TOP GUN", desc: "Make the Tomcat do a barrel roll" }, label: "An F-14 Tomcat flies by", button: "F-14 flyby",
      hint: "Tap the F-14 for a barrel roll!", call: "J calls the jet",
    },
  };
  // a scenery where a jet makes no sense brings a flyer of its own (scenery.flyers)
  const flyer = () => HB.packs.sceneries[HB.spec.scenery]?.flyers?.birthday || JET;

  HB.packs.occasions.birthday = {
    id: "birthday",
    // the page around the card: soft gingham behind the canvas (style.css)
    page: { bg: "#f7d6e6", check: "rgba(255, 250, 242, 0.24)" },
    // loud and fast: more balloons, quicker sparkles; the moments are surprises (js/packs/moments/birthday-*.js)
    intent: { tone: "loud", pace: 1.3 },
    // the goals, in the order of the goals sheet. "trick" is the character's signature goal.
    goals: ["wish", "pop", "pet", "gifts", "pinata", "trick", "topgun"],
    games: { pinata: pinataGame },
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, cake: CAKE, plate: PLATE, flyer: F14, pinata: PINATA, candy: CANDY, lolly: LOLLY },

    // stickers on the corners of the reward print (js/print.js)
    print: { stickers: [{ sprite: HB.SPRITES.BALLOON, swaps: { a: "m", b: "p", c: "W" } }, { sprite: SLICE }, { sprite: HB.SPRITES.BALLOON, swaps: { a: "B", b: "S", c: "C" } }] },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "hat" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from. `candles` returns the slots for the recipient's age:
       1-7 stick candles, 8 or more one number candle per digit, none given 5. */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x, y: table.y - 2 };
        const cake = { x: table.x + 1, y: plate.y - (CAKE.length - 1) };
        return { anchor: cake, parts: [{ sprite: PLATE, ...plate }, { sprite: CAKE, ...cake }] };
      },
      hit: { x: -1, y: 0, w: 36, h: CAKE.length },
      candles(age, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        if (age && age >= 8) {
          // number candles, one per digit
          const digits = String(age).slice(0, 3).split("");
          const w = digits.length * 8 - 2;
          const x0 = Math.round(cx + 17 - w / 2);
          digits.forEach((d, i) => out.push({ kind: "digit", ch: d, x: x0 + i * 8, y: cy - 10, w: 6, color: i % 2 ? "p" : "S", lit: true }));
        } else {
          const n = age || 5;
          const stripes = ["S", "p", "L", "Y", "C", "O", "m"];
          const slot = 32 / n;
          for (let i = 0; i < n; i++) {
            out.push({ kind: "stick", x: cx + 1 + Math.floor(slot * (i + 0.5)) - 1, y: cy - 6, w: 2, color: stripes[i % stripes.length], lit: true });
          }
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "B", b: "S", c: "C", r: "Y", s: "O" }, x: (table) => table.x - 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "m", b: "p", c: "W", r: "S", s: "B" }, x: (table) => table.x - 26,
        hat: { sprite: CROWN, anchor: "crown" },
        text: (c) => `FOR THE ${up(c.noun)}?`, color: "p", worn: (c) => `ROYAL ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "T", b: "G", c: "L", r: "m", s: "P" }, x: (table, width) => width - 14,
        text: () => "SURPRISE!", color: "L" },
    ],

    // The wrapped present on the lock screen: box [base, light, shade], its polka dots, ribbon [base, light, shade].
    lockGift: { box: ["p", "W", "m"], dots: "W", ribbon: ["S", "C", "B"] },

    /* Towed across the sky after the wish. `tow.y` is where the rope leaves
       the sprite and `tow.bannerY` where the banner's top sits, both from the
       sprite's top. `nozzle.y` is the exhaust row. */
    get flyer() { return flyer(); },
    /* "Happy Birthday to You" (public domain melody), 3/4 at ~100bpm */
    song: {
      beat: 0.55,
      notes: { G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784 },
      melody: [
        ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["C5", 1], ["B4", 2],
        ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["D5", 1], ["C5", 2],
        ["G4", 0.75], ["G4", 0.25], ["G5", 1], ["E5", 1], ["C5", 1], ["B4", 1], ["A4", 2],
        ["F5", 0.75], ["F5", 0.25], ["E5", 1], ["C5", 1], ["D5", 1], ["C5", 3],
      ],
    },

    copy: {
      // in the party
      celebrate: "HAPPY BIRTHDAY!",
      relit: "PARTY AGAIN!",
      allOut: "ALL OUT! RELIGHT?",
      centerpiecePokes: ["NOT YET!", "AFTER THE WISH", "MMM CAKE", "WAIT FOR IT!"],
      barrelRoll: "BARREL ROLL!",
      flyerText: (name) => (name ? `HAPPY BIRTHDAY ${name}!` : "HAPPY BIRTHDAY!"),
      snapshotFile: "happy-birthday",
      // `name` is null when the recipient has none (or the font cannot draw it)
      wishes: (c, name) =>
        [
          "YAY!", "BEST DAY EVER", "STAY AWESOME", "MORE CAKE!", c.voice.cheer,
          "LEVEL UP!", "HUGS!", "YOU ROCK", "SO LOVED", "PARTY TIME", "WISH BIG",
          "HIP HIP HOORAY", "♥ ♥ ♥", "CAKE O'CLOCK",
        ].concat(name ? [`HI ${name}!`, `GO ${name}!`] : []),
      // `n` holds the thresholds the engine counts to, so copy and rule cannot drift
      goals: (c, n, ballName) => ({
        wish:   { name: "MAKE A WISH", desc: "Blow out every candle" },
        pop:    { name: "POP STAR",    desc: `Pop ${n.pop} balloons` },
        pet:    { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts:  { name: "UNWRAPPED",   desc: "Open every present" },
        fetch:  { name: "FETCH!",      desc: `Throw the ${ballName} for the ${c.noun} ${n.fetch} times` },
        topgun: flyer().words.goal,
      }),

      // around the party
      startTitle: ["Happy", "Birthday!"],   // one entry per line of the title screen
      // `c` is the character pack, `s` the scenery pack
      stageLabel: (c, s) =>
        `Pixel-art birthday party: ${c.look} in a party hat, a strawberry shortcake with candles, presents, balloons and ${s.label}. ` +
        `${flyer().words.label} towing a birthday banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      get flyerButton() { return flyer().words.button; },
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special birthday reward!",
      title: (name) => (name ? `Happy Birthday, ${name}!` : "Happy Birthday!"),
      subtitle: (age) => (age ? `${age} looks good on you!` : "a tiny pixel party, just for you"),
      collageTitle: (name) => (name ? `Happy Birthday, ${name} ♥` : "Happy Birthday ♥"),
      cardMessage: (c) =>
        "Another trip around the sun! Wishing you a year full of cake, sunny naps, " +
        `happy zoomies and people (and ${c.plural}) who think you're the very best.`,
      cardFrom: (c) => `with love & ${c.sendoff}`,
      // `ground` is what the scenery's floor is made of; `sceneryHint` is its own tip, or undefined
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the balloons to pop them",
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} ${c.moveVerb}`,
        c.trickHint(ground),
        "Open the presents!",
        "Blow out the candles!",
        "Poke around: this party is full of surprises!",
        "Tap the sky for sparkles. Three quick taps bring a pinata!",
        flyer().words.hint,
        ...(coarse
          ? ["Tap high in the sky: three quick taps bring a pinata"]
          : [`Arrow keys walk the ${c.noun}, space jumps, ${flyer().words.call}`]),
        `The ${c.noun} naps if you go quiet...`,
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],

      // the lock screen
      lock: {
        bubbles: (shortDate) => ({
          wait: ["NOT YET!", `OPENS ${shortDate}!`, "NO PEEKING!", "PATIENCE...", "SOON!"],
          day: ["VIP ONLY!", "USE THE KEY!", "ONLY FOR YOU ♥", "WHO GOES THERE?", "KEY PLEASE!"],
        }),
        msgs: (dateLabel) => ({
          wait: `THIS PRESENT UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: [
            "THIS PRESENT IS FOR ONE <b>VERY SPECIAL PERSON</b> ONLY. IF THAT'S YOU, USE THE <b>KEY BOX</b> →",
            "SORRY, <b>BIRTHDAY STAR ONLY</b>! THE CHAINS WON'T BUDGE WITHOUT THE KEY →",
            "ONLY THE <b>BIRTHDAY STAR</b> KNOWS THE PASSWORD. TRY THE <b>KEY BOX</b> →",
            "NO KEY, NO CAKE! <b>USE THE KEY BOX</b> TO OPEN YOUR PRESENT →",
          ],
        }),
        bigDay: "IT'S THE BIG DAY!",
        dayCount: "★ BIRTHDAY STAR ONLY ★",
        welcome: "WELCOME, BIRTHDAY STAR!",
        unwrapping: "<b>HAPPY BIRTHDAY!</b> UNWRAPPING...",
      },
    },
  };
})(window.HB);
