/* ==========================================================================
   OCCASION PACK: christmas
   Art and copy for one occasion: the centerpiece and where its candles go,
   the hat the character wears, what the presents hold, the flyer, the song,
   and every line of text. The mechanics (presents, candles, the flyby) live
   in the engine; this pack dresses them and owns two mini games of its own:
   DECK THE TREE (a tree on the left to hang ornaments on and crown with its
   star) and BUILD A SNOWMAN (three snowballs, then a hat and scarf). On sand
   the tree gets shells and a starfish, and the player builds a sand pal. The
   centerpiece is a buche de Noel, a yule log cake, with the candles standing
   on it. See birthday.js for the Game shape.
   Copy that names the character takes it as `c` (see the character pack).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // a bauble for the reward print, larger than the tree's
  const ORNAMENT_BIG = [
    "....KK....",
    "...KYYK...",
    "...KKKK...",
    ".KKaaaaKK.",
    "KaaWWaaabK",
    "KaWaaaaabK",
    "KYYYYYYYYK",
    "KaaaaaaabK",
    ".KKaabbKK.",
    "...KKKK...",
  ];

  /* Three extra colours, for chocolate: the base palette has no brown. The keys are unused
     by every scenery (packs.js refuses a scenery that redefines one), and are never touched
     if a key is already taken. */
  const COCOA = { q: "#dba88a", j: "#b47a68", x: "#80525c" };
  for (const [k, v] of Object.entries(COCOA)) if (!(k in HB.PALETTE)) HB.PALETTE[k] = v;

  const HAT = [
    "KKK...",
    "KWWK..",
    "KWWRK.",
    ".KRRRK",
    ".KRRmK",
    "KRRRmK",
    "KWWWgK",
    "KKKKKK",
  ];
  const CROWN = [
    "...KK...",
    "..KWYK..",
    "KKKYYKKK",
    "KWYYYYYK",
    ".KYYYYK.",
    ".KYKKYK.",
  ];
  /* candle: 'a' stripe colour is swapped per candle */
  const CANDLE = ["aW", "Wa", "aW", "Wa", "aW", "Wa"];
  /* 4-wide flame centred over a 2-wide candle; 3 flicker frames */
  const FLAME = [
    [".Y..", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YY.", "YWWY", "OWWO", ".OO."],
    ["..Y.", ".YW.", "YWWY", "OYWO", ".OO."],
  ];

  /* ==========================================================================
     THE BUCHE DE NOEL, 36 x 23: a chocolate log lying on its plate, bark ridges down its
     length, a swirl of sponge and cream on the cut end at the right, powdered sugar along the
     top, a holly sprig on the end, two meringue mushrooms in front. Light from the top-left.
     The candles stand on the top edge (row LOG_TOP).
     ========================================================================== */
  const LOG_W = 36, LOG_H = 23, LOG_TOP = 5;
  const HOLLY = [
    "KKK.KKK.",
    "KLGKGGTK",
    ".KGGRRK.",
    "..KRmK..",
    "...KK...",
  ];
  const MUSHROOM = [
    ".KKK.",
    "KWqWK",
    "KgggK",
    ".KWK.",
    ".KWK.",
    ".KKK.",
  ];
  const MUSHROOM_SMALL = MUSHROOM.slice(0, 3).concat(MUSHROOM.slice(4));
  function buildLog() {
    const g = Array.from({ length: LOG_H }, () => Array(LOG_W).fill("."));
    const CAPX = 29, CAPY = 13.5, CRX = 6.8, CRY = 9;
    const norm = (x, y) => [(x - CAPX) / CRX, (y - CAPY) / CRY];
    const inCap = (x, y) => { const [a, b] = norm(x, y); return a * a + b * b <= 1; };
    const inEnd = (x, y) => { const a = (x - 5) / 3, b = (y - CAPY) / CRY; return a * a + b * b <= 1; };
    const inBody = (x, y) => y >= LOG_TOP && y < LOG_H && ((x >= 5 && x <= CAPX) || (x < 5 && inEnd(x, y)));
    const inLog = (x, y) => x >= 0 && y >= 0 && x < LOG_W && y < LOG_H && (inBody(x, y) || inCap(x, y));
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < LOG_H; y++) for (let x = 0; x < LOG_W; x++) {
      if (!inLog(x, y)) continue;
      const r = y - LOG_TOP;
      let ch;
      if (inCap(x, y) && x >= 22) {
        // the cut end: a spiral of sponge and cream wound up in chocolate
        const [a, b] = norm(x, y), d = Math.hypot(a, b), ang = Math.atan2(b, a) / (Math.PI * 2);
        const s = (((d * 2.3 + ang) % 1) + 1) % 1;
        ch = d > 0.8 ? "j" : d < 0.2 ? "W" : s < 0.38 ? "Y" : s < 0.52 ? "W" : "x";
        if (d <= 0.8 && d >= 0.2 && s >= 0.52 && (x + y) % 3 === 0) ch = "j";
      } else {
        // the bark: light on top, dark underneath, ridges running along the log
        ch = r <= 1 ? "q" : r >= 15 ? "x" : "j";
        if (r === 12 && (x + 2) % 10 < 7) ch = "x";
        if (r === 13 && (x + 2) % 10 < 7) ch = "q";
        if (r === 4 && (x + 1) % 8 < 5) ch = "x";
        if (r === 5 && (x + 1) % 8 < 5 && x > 4) ch = "q";
        if (r === 8 && (x + 5) % 9 < 5) ch = "x";
        if (r === 9 && (x + 5) % 9 < 5 && x > 4) ch = "q";
      }
      g[y][x] = ch;
    }
    // outlines: the silhouette, then the rim of the cut end across the body
    for (let y = 0; y < LOG_H; y++) for (let x = 0; x < LOG_W; x++) {
      if (!inLog(x, y)) continue;
      if (nb.some(([dx, dy]) => !inLog(x + dx, y + dy))) g[y][x] = "K";
      else if (inCap(x, y) && x <= CAPX && nb.some(([dx, dy]) => !inCap(x + dx, y + dy))) g[y][x] = "x";
    }
    // powdered sugar: drifts along the top and a dusting on the sides
    const drift = [0, 1, 2, 1, 0, 0, 1, 1, 3, 2, 1, 0, 0, 1, 2, 1, 0, 1, 2, 2, 1, 0, 0];
    drift.forEach((depth, i) => {
      const x = i + 4;
      for (let y = 1; y <= depth + 2; y++) g[LOG_TOP + y][x] = y === depth + 2 ? "g" : "W";
    });
    // a knot where a branch was sawn off
    [[17, 10, "x"], [18, 10, "x"], [19, 10, "x"], [16, 11, "x"], [17, 11, "q"], [18, 11, "q"], [19, 11, "x"], [20, 11, "x"], [17, 12, "x"], [18, 12, "x"], [19, 12, "x"]].forEach(([x, y, ch]) => { g[y][x] = ch; });
    const put = (sprite, ox, oy) => sprite.forEach((row, dy) => row.split("").forEach((ch, dx) => { if (ch !== ".") g[oy + dy][ox + dx] = ch; }));
    put(HOLLY, 26, 2);
    put(HOLLY, 12, 14);
    put(MUSHROOM, 3, LOG_H - MUSHROOM.length);
    put(MUSHROOM_SMALL, 8, LOG_H - MUSHROOM_SMALL.length);
    return g.map((r) => r.join(""));
  }
  const LOG = buildLog();
  // a wide plate, a little longer than the log
  const PLATE = ["K" + "W".repeat(36) + "K", ".K" + "g".repeat(34) + "K."];

  /* Santa's sleigh and one reindeer, side view facing RIGHT (40x15). The rope ties
     on at the back (left edge); the runners leave a trail of star dust. */
  const SLEIGH = [
    "...KKK.....KKKKK...............P.P.P.P..",
    "..KCYSK...KRRRRmK...............P...P...",
    "..KSYSK..KRRRRRmK...............P...P...",
    "..KSYSDKKRWWWWWWWK.............KKKKKKK..",
    "..KDggDPWWKWKOKWK.............KOOOOOOOK.",
    "..KDgDDDWWRWWpWWKK.KKK........KOOOOOKOK.",
    ".KYDDDDPPKRWWWWRRRKRRYK.......KOOOOOKOK.",
    ".KRDPPPPPKRRRRRRRRDDDDDDDDDDDDDOOOOWWWKm",
    ".KYYYDDYYKYYYYYYYYYYYYK.......KOOOOWWWKm",
    ".KRRRRRRRRRRRRRRRRRRRRK.KKKKKKKKKKKKKK..",
    "..KRRRRRRRRRRRmmmmmmmKWKOOOOOOOORWWWK...",
    "K..KKmmmmmmmmmmmmmmKK.WKOOOOOOOOOWWWK...",
    "YKKKKKYYKKKKKKKKYYKKKKYKKRRRRRRRRRRK....",
    "KYYYYYYYYYYYYYYYYYYYYYKKRK.KRK...KRK.KRK",
    ".KKKKKKKKKKKKKKKKKKKKK.KKK.KKK...KKK.KKK",
  ];

  /* ==========================================================================
     THE TREE, 33 x 43: three tiers of boughs with scalloped hems, light on the left and a
     dithered shade side on the right, a trunk and a gold-rimmed red pot. The star is its own
     sprite: it arrives when the last ornament is hung.
     ========================================================================== */
  const TREE_W = 33, TREE_H = 43, TCX = 16;
  const TIERS = [
    { r0: 22, r1: 33, hw0: 6, hw1: 15 },   // the lowest tier is drawn first, so the upper ones hang in front
    { r0: 13, r1: 25, hw0: 4, hw1: 11 },
    { r0: 5, r1: 16, hw0: 1, hw1: 7 },
  ];
  const hemDrop = [2, 1, 0, 0, 1, 2];
  const tierHalf = (t, y) => t.hw0 + (t.hw1 - t.hw0) * ((y - t.r0) / (t.r1 - t.r0));
  function buildTree() {
    const g = Array.from({ length: TREE_H }, () => Array(TREE_W).fill("."));
    // trunk
    for (let y = 30; y <= 36; y++) for (let x = 13; x <= 19; x++) g[y][x] = x === 13 || x === 19 ? "K" : x >= 17 ? "x" : "j";
    TIERS.forEach((t, ti) => {
      const inside = (x, y) => {
        if (y < t.r0 || y > t.r1 || x < 0 || x >= TREE_W) return false;
        if (Math.abs(x - TCX) > tierHalf(t, y) + 0.5) return false;
        return y <= t.r1 - hemDrop[(x + ti * 2) % 6];
      };
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let y = t.r0; y <= t.r1; y++) for (let x = 0; x < TREE_W; x++) {
        if (!inside(x, y)) continue;
        const hw = tierHalf(t, y) + 0.5, lit = (TCX - x) / hw;
        let ch = "G";
        if (lit > 0.4) ch = (x + y) & 1 || lit > 0.65 ? "L" : "G";
        else if (lit < -0.2) ch = "T";
        else if (lit < 0.05) ch = (x + y) & 1 ? "T" : "G";
        if (!inside(x, y + 1) || !inside(x, y + 2)) ch = lit > 0.2 && ch === "L" ? "G" : "T"; // the shadow under a hem
        if ((x * 5 + y * 3) % 11 === 0 && lit > -0.2) ch = "T";
        if (nb.some(([dx, dy]) => !inside(x + dx, y + dy))) ch = "K";
        g[y][x] = ch;
      }
    });
    // the pot: a gold rim, a red body with a cream ribbon
    const POT = [
      "K".repeat(19),
      "KW" + "Y".repeat(15) + "OK",
      "K" + "O".repeat(17) + "K",
      "K" + "pR" + "R".repeat(9) + "mm" + "K",
      "K" + "pR" + "R".repeat(9) + "mm" + "K",
      "K" + "W" + "Y".repeat(10) + "OO" + "K",
      "K" + "pR" + "R".repeat(9) + "mm" + "K",
      "K" + "p" + "R".repeat(8) + "mm" + "K",
      "K".repeat(11),
    ];
    POT.forEach((r, i) => {
      const x0 = TCX - (r.length - 1) / 2;
      r.split("").forEach((ch, dx) => { g[34 + i][x0 + dx] = ch; });
    });
    return g.map((r) => r.join(""));
  }
  const TREE = buildTree();
  // the places an ornament can hang, from the tree's top-left: the middle of a 5 x 5 ball
  const SLOTS = [[16, 10], [12, 18], [20, 19], [16, 23], [9, 27], [23, 27], [16, 30], [7, 31], [25, 31]];
  // the string of lights: a zigzag garland along each tier, top tier first, running back and forth
  const LIGHTS = (() => {
    const out = [];
    [2, 1, 0].forEach((ti, k) => {
      const t = TIERS[ti], y = t.r1 - 4, hw = tierHalf(t, y), pts = [];
      for (let x = Math.round(TCX - hw + 2), i = 0; x <= TCX + hw - 2; x += 4, i++) pts.push([x, y + (i % 2)]);
      if (k === 1) pts.reverse();
      out.push(...pts);
    });
    return out;
  })();
  const STAR = [
    "...K...",
    "..KYK..",
    "KKKYKKK",
    "KYYWYYK",
    ".KYYYK.",
    ".KYKYK.",
    "..K.K..",
  ];
  const STAR_GHOST = { Y: "g", W: "C" };
  /* a 5 x 5 bauble on a gold cap: 'a' is its colour, 'b' its shade */
  const ORNAMENT = [
    "..Y..",
    ".KKK.",
    "KaWaK",
    "KabbK",
    ".KKK.",
  ];
  const SHELL = [
    ".K.K.",
    "KaKaK",
    "KWbaK",
    ".KbK.",
    "..K..",
  ];
  const STARFISH = [
    "...K...",
    "..KOK..",
    "KKOYOKK",
    "KOYROYK",
    ".KOYOK.",
    ".KRKRK.",
    "..K.K..",
  ];
  const ORN_COLORS = [{ a: "R", b: "m" }, { a: "S", b: "B" }, { a: "Y", b: "O" }, { a: "p", b: "m" }, { a: "C", b: "S" }, { a: "O", b: "R" }];
  const ORNAMENTS = 6;           // hung before the star goes on
  const LIGHT_COLORS = ["R", "Y", "S", "p", "G"];

  /* ==========================================================================
     THE SNOWMAN: three snowballs (13, 10 and 9 px across), a top hat, a striped scarf, a
     carrot nose and two stick arms. Balls are drawn from a round mask so the shading is exact.
     ========================================================================== */
  const BALLS = [13, 10, 9];
  const ballCache = new Map();
  function ball(d) {
    if (ballCache.has(d)) return ballCache.get(d);
    const c = (d - 1) / 2, rows = [];
    const inside = (x, y) => Math.hypot(x - c, y - c) <= d / 2;
    for (let y = 0; y < d; y++) {
      let r = "";
      for (let x = 0; x < d; x++) {
        if (!inside(x, y)) { r += "."; continue; }
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(x + dx, y + dy))) { r += "K"; continue; }
        const lit = ((x - c) + (y - c)) / d;       // > 0 toward the bottom-right
        let ch = "W";
        if (lit > 0.3) ch = "g";
        else if (lit > 0.12 && (x + y) & 1) ch = "g";
        else if (lit < -0.3 && (x * 3 + y) % 5 === 0) ch = "C";
        r += ch;
      }
      rows.push(r);
    }
    ballCache.set(d, rows);
    return rows;
  }
  const TOP_HAT = [
    "..KKKKK..",
    "..KPKKK..",
    "..KPKKK..",
    "..KRRRK..",
    "KKKKKKKKK",
  ];
  const SANTA_HAT = [
    "...KKKK..",
    "..KRRRmK.",
    ".KRRRRmWK",
    "KWWWWWWgK",
    "KKKKKKKKK",
  ];
  const SHADES = ["KKKKKKKKK", ".KCK.KCK.", ".KKK.KKK."];
  const BUCKET = [
    "........KKK",
    "........KRK",
    "....YYY..K.",
    "..KKKKKKKK.",
    "..KRWRRmK..",
    ".KKRWRRmK..",
    "KSKYYYYYK..",
    ".KKKRRmK...",
    "...KKKKK...",
  ];
  const LEI = [
    "Rm.......Rm",
    "pYRG...GRYp",
    ".mTpR.RpTm.",
    "...mRYRm...",
    "....pmR....",
  ];
  const DRIFT = [
    ".....WWW...WWWW......",
    "..WCWWWWWWWWWWCW.WW..",
    ".WWWWWWCWWWWWWWWWWWC.",
    "CWWWWWWWWWWWWWWWWCCCg",
    ".ggCCCCCggggCCCCgggg.",
  ];
  const WINTER = {
    name: "snowman", hat: TOP_HAT, colors: ["W", "C", "g"],
    ornament: ORNAMENT, decorations: "ornaments", topper: STAR, star: "star",
    replies: ["HI!", "BRRR!", "HEE HEE", "SNOW FUN!"],
  };
  const TROPICAL = {
    name: "sand pal", hat: SANTA_HAT, colors: ["Y", "W", "q"], swaps: { W: "Y", C: "W", g: "q" },
    ornament: SHELL, decorations: "shells", topper: STARFISH, star: "starfish",
    replies: ["HI!", "SURF'S UP!", "HEE HEE", "SANDY TOES!"],
  };
  /* a little ringed planet, and a tin helmet with an antenna */
  const PLANET = [".KKK.", "KaWaK", "YYWYY", "KabbK", ".KKK."];
  const TIN_HAT = ["....R....", "....K....", "..KKKKK..", ".KWWgggK.", "KKKKKKKKK"];
  const LUNAR = {
    ...WINTER, name: "moon pal", hat: TIN_HAT, ornament: PLANET, decorations: "planets", colors: ["g", "W", "D"], swaps: { W: "g", C: "D", g: "P" },
    replies: ["HI!", "BEEP BOOP!", "HEE HEE", "SO LIGHT!"],
  };
  const FESTIVALS = { grass: WINTER, snow: WINTER, rooftop: WINTER, sand: TROPICAL, moondust: LUNAR };
  const festival = (ground) => HB.forGround(FESTIVALS, ground, "christmas.js FESTIVALS");
  const buildHint = (ground) => `Tap the ${ground === "grass" ? "snow patch" : ground} by the presents three times`;
  const treeHint = (ground) => {
    const { decorations, star } = festival(ground);
    return `Hang ${ORNAMENTS} ${decorations} on the tree, then tap once more for the ${star}`;
  };
  const WAVE_NEAR = 34;     // how close the character passes before the snowman waves

  /* The sounds: jingle bells for ornaments, a soft whump for snowballs. Every note is data
     for env.sfx.play (audio.js), so mute and the shared master volume just work. */
  const BELLS = [2093, 2349, 2637, 3136, 3520, 2794];
  const jingle = (i) => [
    { freq: BELLS[i % BELLS.length], dur: 0.2, type: "triangle", vol: 0.14 },
    { freq: BELLS[i % BELLS.length] * 1.5, dur: 0.26, type: "sine", vol: 0.08, at: 0.05 },
    { freq: BELLS[(i + 2) % BELLS.length] * 2, dur: 0.3, type: "sine", vol: 0.05, at: 0.11 },
  ];
  const WHUMP = [
    { noise: true, freq: 220, dur: 0.3, vol: 0.5, q: 0.5, type: "lowpass" },
    { freq: 120, dur: 0.24, type: "sine", vol: 0.22, slide: -70 },
  ];
  const ROLL = [{ noise: true, freq: 2600, dur: 0.38, vol: 0.07, q: 0.5, type: "highpass" }];
  const POP = [{ freq: 500, dur: 0.12, type: "triangle", vol: 0.12, slide: 500 }, { freq: 1500, dur: 0.1, type: "sine", vol: 0.06, at: 0.08 }];
  const CHIME = [0, 2, 4, 5, 3, 5].map((n, i) => ({ freq: BELLS[n % 6] * (i > 3 ? 2 : 1), dur: 0.34, type: "triangle", vol: 0.12, at: i * 0.1 }));

  /* ---- DECK THE TREE: tap a bough, a bauble hangs there; the last tap crowns the star, the
     lights chase round the tree and the character cheers. ---- */
  function deckTheTree(env) {
    const { REDUCED, draw, dot, inBox, burst, sfx, hearts, say, unlock, hero, state } = env;
    const { ornament, topper } = festival(env.ground.material.id);
    const hung = [];                       // { slot, col, t }
    let starT = -1, doneT = 0, cheerAt = -1;
    const tree = () => ({ x: Math.max(4, Math.round(env.LW * 0.06)), y: env.FEET - TREE_H });
    const free = () => SLOTS.map((s, i) => i).filter((i) => !hung.some((o) => o.slot === i));
    const onHero = (x, y) => inBox(x, y, hero.x - 2, hero.y - 5, hero.width + 4, 26);
    const at = (i) => { const t = tree(); return [t.x + SLOTS[i][0], t.y + SLOTS[i][1]]; };
    const halfAt = (y) => TIERS.reduce((m, t) => (y >= t.r0 && y <= t.r1 ? Math.max(m, tierHalf(t, y)) : m), 0);

    /* A small door for a moment (js/packs/moments/christmas-*): it reads the tree and may add to it.
       `hangs` counts every ornament ever hung; `afterHang(hungNow)` and `afterCrown()` are called by the
       tree; `knock()` takes the newest ornament off and returns where it hung; `holdStar` keeps the star
       off the top (a cat sits there) until `giveStar()`; `glow` > 0 turns the lights on without the star. */
    const hook = (HB.christmasTree = {
      hangs: 0, holdStar: false, glow: 0, afterHang: null, afterCrown: null,
      tree, halfAt, TREE_W, TREE_H, TCX,
      hung: () => hung.length,
      knock() {
        const o = hung.pop();
        if (!o) return null;
        const [x, y] = at(o.slot);
        return { x, y, col: o.col };
      },
      giveStar() { hook.holdStar = false; starT = 0; },
      lightsOn() { if (hook.glow <= 0) hook.glow = 0.001; },
    });

    function hang(x, y) {
      const open = free();
      const slot = open.sort((a, b) => Math.hypot(at(a)[0] - x, at(a)[1] - y) - Math.hypot(at(b)[0] - x, at(b)[1] - y))[0];
      const col = ORN_COLORS[hung.length % ORN_COLORS.length];
      hung.push({ slot, col, t: REDUCED ? 1 : 0 });
      hook.hangs++;
      const [px, py] = at(slot);
      sfx.play(jingle(hung.length - 1));
      burst(px, py, 6, { colors: ["Y", "W", col.a], min: 8, max: 26, up: 14 });
      if (hook.afterHang) hook.afterHang(hung.length, px, py);
    }
    function crown() {
      starT = REDUCED ? 1 : 0;
      const t = tree();
      sfx.play(CHIME);
      burst(t.x + TCX, t.y + 3, 22, { colors: ["Y", "W", "O", "p", "S"], min: 12, max: 44, up: 16 });
      unlock("deck");
      cheerAt = REDUCED ? 0.4 : 1.2;
      hero.walkTo(t.x + TREE_W - 4);
      if (hook.afterCrown) hook.afterCrown();
    }

    return {
      click(x, y) {
        const t = tree();
        if (!inBox(x, y, t.x - 1, t.y + 3, TREE_W + 2, TREE_H - 3)) return false;
        if (onHero(x, y)) return false;      // a tap on the character is a pet
        if (hung.length < ORNAMENTS) hang(x, y);
        else if (starT < 0) crown();
        else {                                // finished: the tree twinkles back
          sfx.play(jingle(hung.length + (state.t | 0)));
          burst(t.x + TCX + (x - t.x - TCX) * 0.6, y, 4, { colors: ["Y", "W"], min: 6, max: 20, up: 10 });
        }
        return true;
      },
      update(dt) {
        for (const o of hung) o.t += dt;
        if (starT >= 0) { starT += dt; doneT += dt; }
        if (hook.glow > 0) hook.glow += dt;
        if (cheerAt >= 0 && (cheerAt -= dt) < 0) {
          cheerAt = -1;
          hero.jump(); say("SO PRETTY!", 1.8);
          const t = tree();
          hearts(t.x + TREE_W, hero.y - 4, 4);
        }
      },
      drawMid(ctx) {
        const t = tree(), done = starT >= 0;
        draw(ctx, TREE, t.x, t.y);
        // the string of lights: they chase round the tree once it has its star
        if ((done && (REDUCED || starT > 0.5)) || hook.glow > 0) {
          const head = REDUCED ? -1 : Math.floor(env.beat(9, 6, done ? doneT : hook.glow));
          LIGHTS.forEach(([lx, ly], i) => {
            const d = head < 0 ? 0 : (((head - i) % 6) + 6) % 6;
            const col = LIGHT_COLORS[i % LIGHT_COLORS.length];
            if (head < 0) { if (i % 2 === 0) dot(ctx, t.x + lx, t.y + ly, col); return; }
            if (d === 0) { dot(ctx, t.x + lx, t.y + ly, "W"); dot(ctx, t.x + lx - 1, t.y + ly, col); dot(ctx, t.x + lx + 1, t.y + ly, col); }
            else if (d < 3) dot(ctx, t.x + lx, t.y + ly, col);
          });
        }
        // baubles: a drop and a bounce when they land
        for (const o of hung) {
          const [px, py] = at(o.slot);
          const u = Math.min(1, o.t / 0.35);
          const off = REDUCED || u >= 1 ? 0 : -Math.round(Math.abs(Math.cos(u * Math.PI * 1.5)) * 8 * (1 - u));
          draw(ctx, ornament, px - 2, py - 2 + off, { swaps: o.col });
        }
        // the star: a ghost once every bauble is hung, then the real one dropping on
        if (done && hook.holdStar) { /* a cat has the top spot */ }
        else if (done) {
          const u = REDUCED ? 1 : Math.min(1, starT / 0.4);
          draw(ctx, topper, t.x + TCX - 3, t.y - Math.round((1 - u) * 10));
          if (!REDUCED && u >= 1) {
            const f = Math.floor(env.beat(3, 2)) & 1;
            dot(ctx, t.x + TCX, t.y - 2 - f, "W"); dot(ctx, t.x + TCX - 5 - f, t.y + 3, "Y"); dot(ctx, t.x + TCX + 5 + f, t.y + 3, "Y");
          }
        } else if (hung.length >= ORNAMENTS) {
          const blink = REDUCED || Math.floor(env.beat(2, 2)) & 1;
          draw(ctx, topper, t.x + TCX - 3, t.y, { swaps: blink ? undefined : STAR_GHOST });
        }
      },
      progress: () => [hung.length + (starT >= 0 ? 1 : 0), ORNAMENTS + 1], // every bauble, then the star
      next() {
        const t = tree();
        if (starT >= 0) return null;
        // When the pet blocks every free bough, the treetop still takes a tap.
        const top = [t.x + TCX, t.y + 6];
        if (hung.length >= ORNAMENTS) return top;
        return free().map(at).find(([x, y]) => !onHero(x, y)) || top;
      },
    };
  }

  /* ---- BUILD A SNOWMAN: tap the snow by the presents three times. Each tap rolls a bigger
     snowball in; they stack, then a hat and a scarf pop on. Walk past and it waves. ---- */
  function buildSnowman(env) {
    const { REDUCED, draw, dot, clamp, inBox, burst, sfx, say, unlock, hero, floatText, state } = env;
    const ground = env.ground.material.id;
    const figure = festival(ground);
    const paint = { swaps: figure.swaps };
    const rolling = [];                    // { k, sx, t, landed }
    let landed = 0, dress = -1, hatSaid = false, scarfSaid = false, doneT = -1, waveT = 0, waveCool = 0, lastX = null, jiggle = 0, pokes = 0;
    const GIFT_X = () => env.LW - 68;      // the left edge of the leftmost present

    // the snowman stands between where the character starts and the presents
    const cx = () => Math.round((Math.round(env.LW * 0.3) + 26 + GIFT_X()) / 2);
    const base = () => env.FEET + 1;       // the bottom row of the lowest ball
    const centreY = (k) => {
      const b = base();
      return k === 0 ? b - BALLS[0] / 2 : k === 1 ? b - BALLS[0] - BALLS[1] / 2 + 2 : b - BALLS[0] - BALLS[1] - BALLS[2] / 2 + 4;
    };
    const midTop = () => base() - BALLS[0] - BALLS[1] + 2;
    const headTop = () => midTop() - BALLS[2] + 2;
    const zone = () => ({ x0: cx() - 10, x1: Math.min(cx() + 10, GIFT_X() - 2) });
    const onHero = (x, y) => inBox(x, y, hero.x - 2, hero.y - 5, hero.width + 4, 26);
    const hatT = () => dress - 0.35, scarfT = () => dress - 0.8;   // negative until the hat / scarf is due
    const built = () => hatT() >= 0 && scarfT() >= 0;
    const ease = (u) => 1 - Math.pow(1 - u, 3);
    /* the door for a moment (js/packs/moments/christmas-*): where the face is, and what the nose is */
    const sm = (HB.christmasSnowman = {
      nose: "carrot",                                   // "carrot" | "none" | "big"
      done: () => doneT >= 0,
      cx, headTop, base, bodyW: () => BALLS[0],
    });

    function land(r) {
      r.landed = true; landed++;
      sfx.play(WHUMP);
      burst(cx(), centreY(r.k) + BALLS[r.k] / 2, 7, { colors: figure.colors, min: 8, max: 26, up: 14 });
      if (landed === 3) {
        dress = REDUCED ? 9 : 0;        // a beat, then the hat pops on, then the scarf
        hatSaid = scarfSaid = REDUCED;
        if (REDUCED) finish();
      }
    }
    function finish() {
      doneT = 0;
      unlock("snowman");
      say(up(figure.name) + "!", 1.6);
      hero.jump();
    }

    return {
      click(x, y) {
        if (built() && doneT >= 0) {
          // the finished snowman: poke it and it jiggles and says hello
          if (!inBox(x, y, cx() - 9, headTop() - 6, 18, base() - headTop() + 6) || onHero(x, y)) return false;
          jiggle = REDUCED ? 0 : 0.3;
          waveT = Math.max(waveT, 1.2);
          floatText(figure.replies[pokes++ % figure.replies.length], cx(), headTop() - 8, "m");
          sfx.play(POP);
          return true;
        }
        const z = zone();
        if (rolling.length >= 3 || x < z.x0 || x > z.x1 || y < env.GROUND - 2 || y > env.LH) return false;
        if (onHero(x, y)) return false;
        if (rolling.some((r) => !r.landed)) return true;   // one ball at a time: it is still rolling
        const r = { k: rolling.length, sx: clamp(x, z.x0, z.x1), t: REDUCED ? 9 : 0, landed: false };
        rolling.push(r);
        sfx.play(ROLL);
        if (REDUCED) land(r);
        return true;
      },
      update(dt) {
        for (const r of rolling) {
          if (r.landed) continue;
          r.t += dt;
          if (r.t >= (r.k === 0 ? 0.5 : 0.85)) land(r);
        }
        if (dress >= 0) dress += dt;
        if (!hatSaid && hatT() >= 0) { hatSaid = true; sfx.play(POP); burst(cx(), headTop() - 2, 6, { colors: ["W", "Y", "p"], min: 8, max: 24, up: 12 }); }
        if (!scarfSaid && scarfT() >= 0) { scarfSaid = true; sfx.play(POP); burst(cx(), midTop(), 6, { colors: ["R", "W", "p"], min: 8, max: 24, up: 12 }); }
        if (doneT < 0 && scarfSaid && scarfT() >= 0.3) finish();
        if (doneT >= 0) doneT += dt;
        if (jiggle > 0) jiggle -= dt;
        // it waves when the character walks past
        if (waveT > 0) waveT -= dt;
        if (waveCool > 0) waveCool -= dt;
        const mid = hero.x + hero.width / 2;
        if (built() && lastX !== null && Math.abs(hero.x - lastX) > 0.05 && Math.abs(mid - cx()) < WAVE_NEAR && waveCool <= 0) {
          waveT = 1.8; waveCool = 5;
          floatText("HI!", cx() + 4, headTop() - 8, "m", { life: 1.1 });
        }
        lastX = hero.x;
      },
      drawMid(ctx) {
        const X = cx(), bx = (d) => X - Math.floor(d / 2);
        if (ground === "grass") draw(ctx, DRIFT, X - 10, base() - 3);
        if (ground === "sand" && !rolling.length) draw(ctx, BUCKET, X - 5, base() - BUCKET.length);
        const jig = jiggle > 0 ? (Math.floor(jiggle * 20) & 1 ? 1 : -1) : 0;
        // what has landed stays put; what is rolling is drawn at its place along the way
        for (const r of rolling) {
          const d = BALLS[r.k];
          if (r.landed) { draw(ctx, ball(d), bx(d) + (r.k ? jig : 0), Math.round(centreY(r.k) - d / 2), paint); continue; }
          const roll = 0.5, u1 = Math.min(1, r.t / roll), size = Math.max(3, Math.round(3 + (d - 3) * ease(u1)));
          const gx = r.sx + (X - r.sx) * ease(u1), gy = base() - size / 2;
          let px = gx, py = gy;
          if (r.k > 0 && r.t > roll) {
            const u2 = Math.min(1, (r.t - roll) / 0.35), tgt = centreY(r.k);
            px = X; py = gy + (tgt - gy) * ease(u2) - Math.sin(u2 * Math.PI) * 6;
          }
          const dd = r.k > 0 && r.t > roll ? d : size;
          draw(ctx, ball(dd), Math.round(px - dd / 2), Math.round(py - dd / 2), paint);
          if (r.t <= roll && !REDUCED) { dot(ctx, gx - size / 2 - 2, base() - 1, figure.colors[2]); dot(ctx, gx - size / 2 - 5, base() - 1, figure.colors[1]); }
        }
        if (landed >= 3) {
          const hy = headTop(), my = midTop();
          // face and buttons on the balls: coal eyes and smile, a carrot nose, rosy cheeks
          dot(ctx, X - 2, hy + 3, "K"); dot(ctx, X + 2, hy + 3, "K");
          if (ground === "sand") draw(ctx, SHADES, X - 4, hy + 2);
          else if (sm.nose !== "none") {
            dot(ctx, X, hy + 4, "O"); dot(ctx, X + 1, hy + 4, "O"); dot(ctx, X + 2, hy + 5, "R");
            if (sm.nose === "big") { dot(ctx, X + 2, hy + 4, "O"); dot(ctx, X + 3, hy + 5, "O"); dot(ctx, X + 4, hy + 6, "R"); dot(ctx, X, hy + 5, "R"); }
          }
          dot(ctx, X - 3, hy + 5, "p"); dot(ctx, X + 3, hy + 4, "p");
          dot(ctx, X - 2, hy + 6, "K"); dot(ctx, X - 1, hy + 7, "K"); dot(ctx, X, hy + 7, "K"); dot(ctx, X + 1, hy + 7, "K"); dot(ctx, X + 2, hy + 6, "K");
          dot(ctx, X, my + 5, "K"); dot(ctx, X, my + 7, "K");
          // stick arms: the left one rests, the right one waves while the character is near
          const arm = (sx, sy, dir, up) => {
            const pts = up === 2 ? [[1, -1], [2, -2], [3, -3], [4, -4], [5, -5]] : up === 1 ? [[1, 0], [2, -1], [3, -1], [4, -2], [5, -2]] : [[1, 1], [2, 1], [3, 2], [4, 2], [5, 3]];
            pts.forEach(([ax, ay]) => dot(ctx, sx + dir * ax, sy + ay, "K"));
            const [fx, fy] = pts[3];               // a twig fork near the hand
            dot(ctx, sx + dir * (fx + 1), fy < 0 ? sy + fy - 2 : sy + fy + 1, "K");
          };
          const ay = my + 4;
          arm(X - 5, ay, -1, 0);
          const waving = waveT > 0 && built();
          arm(X + 4, ay, 1, waving ? (REDUCED ? 2 : (Math.floor(env.beat(5, 2)) & 1 ? 2 : 1)) : 0);
        }
        // the scarf, then the hat: each pops in from above
        if (scarfT() >= 0 && ground === "sand") {
          draw(ctx, LEI, X - 5, midTop() - Math.round((1 - Math.min(1, scarfT() / 0.18)) * 6));
        } else if (scarfT() >= 0) {
          const u = Math.min(1, scarfT() / 0.18), y = midTop() + 1 - Math.round((1 - u) * 6);
          "KRWRRWRRWRK".split("").forEach((ch, i) => dot(ctx, X - 5 + i, y, ch));
          "KmRmmRmmRmK".split("").forEach((ch, i) => dot(ctx, X - 5 + i, y + 1, ch));
          const sw = REDUCED ? 0 : Math.floor(env.beat(2, 2)) & 1;
          [["R", 0], ["W", 1], ["R", 2], ["W", 3], ["K", 4]].forEach(([ch, dy]) => { dot(ctx, X + 2 + sw, y + 2 + dy, ch); dot(ctx, X + 3 + sw, y + 2 + dy, dy === 4 ? "K" : ch === "R" ? "m" : "g"); });
        }
        if (hatT() >= 0) {
          const u = Math.min(1, hatT() / 0.25), drop = REDUCED ? 0 : Math.round((1 - ease(u)) * 12);
          draw(ctx, figure.hat, X - 4, headTop() - 4 - drop + (hatT() > 0.25 && hatT() < 0.4 && !REDUCED ? 1 : 0));
        }
      },
      progress: () => [landed, 3],
      next() {
        const z = zone();
        if (landed >= 3 || rolling.length >= 3 || rolling.some((r) => !r.landed)) return null;
        // On narrow screens the fetch ball can rest in this zone. Tap below it.
        const y = HB.pack.character.trick === "fetch" ? base() : env.FEET - 2;
        for (let x = Math.round((z.x0 + z.x1) / 2); x >= z.x0; x -= 2) if (!onHero(x, y)) return [x, y];
        for (let x = Math.round((z.x0 + z.x1) / 2); x <= z.x1; x += 2) if (!onHero(x, y)) return [x, y];
        return [Math.round((z.x0 + z.x1) / 2), y];
      },
    };
  }

  const up = (s) => s.toUpperCase();

  HB.packs.occasions.christmas = {
    id: "christmas",
    // the page around the card: soft gingham behind the canvas (style.css)
    page: { bg: "#d3e6d9", check: "rgba(255, 250, 242, 0.30)" },
    // cozy: fewer balloons, slower sparkles
    intent: { tone: "cozy", pace: 0.7 },
    /* The goals, in the order of the goals sheet. "trick" is the character's signature goal;
       deck and snowman are this occasion's own games (below). Balloons and the sky still
       pop and sparkle, but unlock nothing here. */
    goals: ["wish", "deck", "snowman", "pet", "gifts", "trick", "topgun"],
    games: {
      deck: {
        goal: (c, n, ground) => ({ name: "DECK THE TREE", desc: treeHint(ground) }),
        create: deckTheTree,
      },
      snowman: {
        goal: (c, n, ground) => ({ name: `BUILD A ${up(festival(ground).name)}`, desc: buildHint(ground) }),
        create: buildSnowman,
      },
    },
    sprites: { hat: HAT, crown: CROWN, candle: CANDLE, flame: FLAME, log: LOG, plate: PLATE, flyer: SLEIGH, table: HB.buildTable("R"), tree: TREE, star: STAR, ornament: ORNAMENT, holly: HOLLY, mushroom: MUSHROOM, topHat: TOP_HAT,
      shell: SHELL, starfish: STARFISH, santaHat: SANTA_HAT, lei: LEI, drift: DRIFT, shades: SHADES, bucket: BUCKET },

    // stickers on the corners of the reward print (js/print.js)
    print: { stickers: [{ sprite: STAR }, { sprite: HOLLY }, { sprite: ORNAMENT_BIG, swaps: { a: "R", b: "m" } }] },

    // what the character wears from the start; `anchor` names a point in the character pack
    hat: { sprite: HAT, anchor: "hat" },

    /* The centerpiece stands on the table. `layout` places its parts from the
       table's top-left; `anchor` is where candles, the wind and the poke box
       are measured from (the log's top-left). `candles` returns the slots for
       the recipient's age: 1-7 stick candles, 8 or more one number candle per
       digit, none given 5. They stand on the log's top edge (LOG_TOP). */
    centerpiece: {
      layout(table) {
        const plate = { x: table.x - 1, y: table.y - 2 };
        const log = { x: plate.x + 1, y: plate.y - (LOG_H - 1) };
        return { anchor: log, parts: [{ sprite: PLATE, ...plate }, { sprite: LOG, ...log }] };
      },
      hit: { x: -1, y: 0, w: 38, h: LOG_H },
      candles(age, anchor) {
        const cx = anchor.x, cy = anchor.y, out = [];
        if (age && age >= 8) {
          // number candles, one per digit
          const digits = String(age).slice(0, 3).split("");
          const w = digits.length * 7 - 1;
          const x0 = Math.round(cx + 15 - w / 2);
          digits.forEach((d, i) => out.push({ kind: "digit", ch: d, x: x0 + i * 7, y: cy + LOG_TOP - 10, w: 6, color: i % 2 ? "G" : "R", lit: true }));
        } else {
          const n = age || 5;
          const stripes = ["R", "G", "Y", "m", "L", "S", "O"];
          const slot = 22 / n;
          for (let i = 0; i < n; i++) {
            const x = cx + 4 + Math.floor(slot * (i + 0.5)) - 1;
            out.push({ kind: "stick", x, y: cy + LOG_TOP - 5, w: 2, color: stripes[i % stripes.length], lit: true });
          }
        }
        return out;
      },
    },

    /* The three presents, left to right. `kind` picks the mechanic:
       treat (the character's treat drops), hat (a hat flies to the character
       and stays), balloons (a bunch floats up). `x` is the present's left edge. */
    gifts: [
      { kind: "treat", swaps: { a: "m", b: "R", c: "p", r: "W", s: "g" }, x: (table) => table.x - 13,
        text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "T", b: "G", c: "L", r: "Y", s: "O" }, x: (table) => table.x - 26,
        hat: { sprite: CROWN, anchor: "crown" },
        text: (c) => `A STAR FOR THE ${up(c.noun)}?`, color: "Y", worn: (c) => `STAR ${up(c.noun)}!` },
      { kind: "balloons", swaps: { a: "B", b: "S", c: "C", r: "R", s: "m" }, x: (table, width) => width - 14,
        text: () => "HO HO HO!", color: "p" },
    ],

    // The wrapped present on the lock screen: box [base, light, shade], its polka dots, ribbon [base, light, shade].
    lockGift: { box: ["R", "W", "m"], dots: "W", ribbon: ["G", "L", "T"] },

    /* Santa's sleigh and a reindeer tow the banner. `tow.y` is where the rope leaves
       the sprite and `tow.bannerY` where the banner's top sits, both from the
       sprite's top. `nozzle.y` is the row the star dust leaves from. */
    flyer: {
      sprite: SLEIGH, w: 40, h: 15,
      tow: { y: 10, bannerY: 5, rope: "D" },
      nozzle: { y: 12 },
      trail: ["W", "Y", "C", "L", "S"],
      flame: ["W", "Y", "Y", "C", "S"],
      banner: { edge: "K", fill: "W", trim: "R", ink: "T" },
      // the pass: sleigh bells, a short bright note every 0.11 s (see sfx.flyer)
      sound: { jingle: { notes: [2093, 2637, 2349, 3136, 2637], gap: 0.11, len: 0.08, type: "triangle", vol: 0.07 } },
    },

    /* "We Wish You a Merry Christmas" (traditional, public domain), 3/4 */
    song: {
      beat: 0.45,
      notes: { D4: 294, E4: 330, Fs4: 370, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587 },
      melody: [
        ["D4", 1],
        ["G4", 1], ["G4", 0.5], ["A4", 0.5], ["G4", 0.5], ["Fs4", 0.5],
        ["E4", 1], ["E4", 1], ["E4", 1],
        ["A4", 1], ["A4", 0.5], ["B4", 0.5], ["A4", 0.5], ["G4", 0.5],
        ["Fs4", 1], ["D4", 1], ["D4", 1],
        ["B4", 1], ["B4", 0.5], ["C5", 0.5], ["B4", 0.5], ["A4", 0.5],
        ["G4", 1], ["E4", 1], ["D4", 0.5], ["D4", 0.5],
        ["E4", 1], ["A4", 1], ["Fs4", 1],
        ["G4", 3],
      ],
    },

    copy: {
      // in the party
      celebrate: "MERRY CHRISTMAS!",
      relit: "LIGHT IT UP!",
      allOut: "ALL OUT! RELIGHT?",
      centerpiecePokes: ["SMELLS COZY", "SAVE A SLICE", "MAKE A WISH FIRST"],
      barrelRoll: "LOOP-DE-LOOP!",
      flyerText: (name) => (name ? `MERRY CHRISTMAS ${name}!` : "MERRY CHRISTMAS!"),
      snapshotFile: "merry-christmas",
      // `name` is null when the recipient has none (or the font cannot draw it)
      wishes: (c, name, ground) =>
        [
          "HO HO HO!", ground === "sand" ? "COCONUTS!" : "MORE COCOA?", "SO COZY", "WARM HUGS", c.voice.cheer,
          "PEACE & JOY", "STAY AWHILE", "GLOW GLOW", "WISH BIG", ground === "sand" ? "SEA BREEZE" : ground === "moondust" ? "STARRY NIGHT" : "SOFT SNOW",
          "JINGLE BELLS", "♥ ♥ ♥", "NICE LIST!",
        ].concat(name ? [`HI ${name}!`, `MERRY ${name}!`] : []),
      // `n` holds the thresholds the engine counts to, so copy and rule cannot drift
      goals: (c, n, ballName) => ({
        wish:   { name: "MAKE A WISH", desc: "Blow out every candle on the yule log" },
        pet:    { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts:  { name: "UNWRAPPED",   desc: "Open every present" },
        fetch:  { name: "FETCH!",      desc: `Throw the ${ballName} for the ${c.noun} ${n.fetch} times` },
        topgun: { name: "SLEIGH RIDE", desc: "Make Santa's sleigh do a loop-de-loop" },
      }),

      // around the party
      startTitle: ["Merry", "Christmas!"],   // one entry per line of the title screen
      // `c` is the character pack, `s` the scenery pack
      stageLabel: (c, s) =>
        `Pixel-art Christmas party: ${c.look} in a Santa hat, a yule log cake with candles, a Christmas tree to decorate with ${festival(s.ground).decorations}, a ${festival(s.ground).name} to build, presents, balloons and ${s.label}. ` +
        `Santa's sleigh and a reindeer fly by towing a Christmas banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      flyerButton: "Sleigh flyby",
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special Christmas reward!",
      title: (name) => (name ? `Merry Christmas, ${name}!` : "Merry Christmas!"),
      subtitle: (age) => (age ? `${age} years of Christmas magic!` : "a cozy pixel Christmas, just for you"),
      collageTitle: (name) => (name ? `Merry Christmas, ${name} ♥` : "Merry Christmas ♥"),
      cardMessage: (c) =>
        "Wishing you a season full of treats, cozy naps, twinkly lights " +
        `and people (and ${c.plural}) who think you're the very best.`,
      cardFrom: (c) => `with love & ${c.sendoff}`,
      // `ground` is what the scenery's floor is made of; `sceneryHint` is its own tip, or undefined
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the balloons to pop them",
        treeHint(ground),
        buildHint(ground),
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} ${c.moveVerb}`,
        c.trickHint(ground),
        "Open the presents!",
        "Blow out the yule log candles!",
        "Tap the sky for sparkle bursts",
        "Tap Santa's sleigh for a loop-de-loop!",
        ...(coarse
          ? ["Tap high in the sky for sparkles"]
          : [`Arrow keys walk the ${c.noun}, space jumps, J calls the sleigh`]),
        `Walk past the ${festival(ground).name} and it waves`,
        `The ${c.noun} naps if you go quiet...`,
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],

      // the lock screen
      lock: {
        bubbles: (shortDate) => ({
          wait: ["NO PEEKING!", `OPENS ${shortDate}!`, "NOT YET!", "SANTA SAYS WAIT", "SOON!"],
          day: ["HO HO HO!", "USE THE KEY!", "ONLY FOR YOU ♥", "WHO GOES THERE?", "KEY PLEASE!"],
        }),
        msgs: (dateLabel) => ({
          wait: `THIS PRESENT UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: [
            "THIS PRESENT IS FOR ONE <b>VERY SPECIAL PERSON</b> ONLY. IF THAT'S YOU, USE THE <b>KEY BOX</b> →",
            "SORRY, <b>NICE LIST ONLY</b>! THE CHAINS WON'T BUDGE WITHOUT THE KEY →",
            "ONLY THE <b>CHRISTMAS STAR</b> KNOWS THE PASSWORD. TRY THE <b>KEY BOX</b> →",
            "NO KEY, NO COCOA! <b>USE THE KEY BOX</b> TO OPEN YOUR PRESENT →",
          ],
        }),
        bigDay: "IT'S CHRISTMAS!",
        dayCount: "★ NICE LIST ONLY ★",
        welcome: "WELCOME, CHRISTMAS STAR!",
        unwrapping: "<b>MERRY CHRISTMAS!</b> UNWRAPPING...",
      },
    },
  };
})(window.HB);
