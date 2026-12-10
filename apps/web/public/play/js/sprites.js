/* ==========================================================================
   PALETTE + SPRITES
   --------------------------------------------------------------------------
   Palette: an 18-colour bright pastel set built as hue-shifted ramps
   (butter -> peach -> salmon -> rose -> mauve, ice -> baby blue ->
   cornflower, pistachio -> mint -> sea-mint). Every pixel on the canvas
   comes from this table, which keeps the scene cohesive. Outlines are a
   soft plum, never black, so everything stays cute and gentle.

   Lighting rule used by every sprite: light comes from the TOP-LEFT (the
   sun). Highlights sit top-left, shadows bottom-right, and shadows are
   hue-shifted (peach -> salmon -> rose) instead of just darkened.

   Sprite format: an array of equal-length strings, one char per pixel,
   looked up in PALETTE. "." is transparent. Lowercase a/b/c/r/s are
   placeholders that get swapped per instance (balloon / gift colours).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const PALETTE = {
    K: "#4b3b57", // soft plum ink: outlines, eyes (never pure black — keeps it cute)
    P: "#a27fae", // mauve: deep shadow
    R: "#f4978e", // salmon: warm shadow on fur, jam
    O: "#ffc09a", // peach: fur, flame edge
    Y: "#ffeaa0", // butter: highlights, sun, flame
    L: "#d2f7b8", // pistachio: grass highlight
    G: "#a5e3a9", // mint: grass
    T: "#74c4a8", // sea-mint: grass shadow, near hills
    N: "#b9c6ff", // periwinkle: top of the sky
    B: "#8fa8f5", // cornflower: blue shadows
    S: "#ade0ff", // baby blue: sky
    C: "#dcfbff", // ice: sky near horizon, glints
    W: "#fffaf2", // cream white
    g: "#e2d8ee", // lavender mist: cloud shade, smoke
    D: "#c0a9d6", // lilac: bunting string
    F: "#cdbdf0", // lavender: far hills
    // party extensions
    p: "#ffc4dd", // bubblegum: icing, blush, party hat
    m: "#f290b8", // rose: icing shadow
  };

  /* Colour ramps, dark -> light. Balloons/gifts use [shade, base, light]. */
  const BALLOON_RAMPS = {
    pink:   ["m", "p", "W"],
    yellow: ["O", "Y", "W"],
    mint:   ["T", "G", "L"],
    blue:   ["B", "S", "C"],
    lilac:  ["P", "D", "g"],
    coral:  ["m", "R", "p"],
  };
  /* Sparkle bursts fade bright -> deeper over their life. */
  const FIRE_RAMPS = {
    gold:  ["W", "Y", "Y", "O", "R"],
    ice:   ["W", "C", "S", "B", "B"],
    lime:  ["W", "L", "G", "T", "T"],
    candy: ["W", "p", "p", "m", "m"],
    lilac: ["W", "g", "D", "P", "P"],
    ember: ["Y", "O", "R", "R"],
  };
  const CONFETTI = ["Y", "p", "C", "L", "O", "S", "W", "m"];

  /* ------------------------------------------------------------ PARTY --- */
  const BALLOON = [
    "..KKKKK..",
    ".KbbbbbK.",
    "KbWcbbbaK",
    "KbcbbbbaK",
    "KbbbbbbaK",
    "KbbbbbaaK",
    ".KbbbaaK.",
    "..KaaaK..",
    "...KbK...",
  ];
  const POP = [
    "....W....",
    ".W..Y..W.",
    "..Y...Y..",
    ".........",
    "WY.....YW",
    ".........",
    "..Y...Y..",
    ".W..Y..W.",
    "....W....",
  ];

  /* Table with a gingham cloth in colour `cloth` (default bubblegum). Width is fixed at 36. */
  function buildTable(cloth = "p") {
    const w = 36, iw = w - 2;
    const check = (off) =>
      Array.from({ length: iw }, (_, i) => (((i >> 1) + off) % 2 ? cloth : "W")).join("");
    const scallop = Array.from({ length: w }, (_, i) => (i % 4 === 3 ? "." : "K")).join("");
    const rows = [
      "." + "K".repeat(iw) + ".",
      "K" + "W".repeat(iw) + "K",
      "K" + check(0) + "K",
      "K" + check(1) + "K",
      scallop,
    ];
    const leg = (s) => {
      const r = ".".repeat(w).split("");
      r[3] = "K"; r[4] = s; r[5] = "K";
      r[w - 6] = "K"; r[w - 5] = s; r[w - 4] = "K";
      return r.join("");
    };
    for (let i = 0; i < 7; i++) rows.push(leg(i < 2 ? "P" : "R"));
    rows.push(leg("K"));
    return rows;
  }
  const TABLE = buildTable();

  /* Gift: lid (rows 0-5) + box (rows 0-5). a/b/c = box ramp, r = ribbon */
  const GIFT_LID = [
    "..KK...KK..",
    ".KrrK.KrrK.",
    "..KKKrKKK..",
    "KKKKKKKKKKK",
    "KcbbbrbbbaK",
    "KKKKKKKKKKK",
  ];
  const GIFT_BOX = [
    ".KcbbrbbaK.",
    ".KbbbrbbaK.",
    ".KbbbrbbaK.",
    ".KbbbrbbaK.",
    ".KaaasaaaK.",
    ".KKKKKKKKK.",
  ];
  const GIFT_OPEN_BOX = [".KFFFFFFFK."].concat(GIFT_BOX.slice(1));

  const HEART = [".p.p.", "pWppp", "ppppm", ".pmm.", "..m.."];

  /* fetch ball, 5x5: pink with a highlight and a mint stripe */
  const BALL = [".KKK.", "KWpmK", "KLLLK", "KppmK", ".KKK."];

  /* little paw print left where you click the grass */
  const PAW = [".K.K.", "K.K.K", ".KKK.", ".KKK."];

  const SPRITES = {
    BALLOON, POP, TABLE, GIFT_LID, GIFT_BOX, GIFT_OPEN_BOX, HEART, PAW, BALL,
  };

  /* ------------------------------------------------- sprite compiler ----
     Each (grid, swaps) pair is rendered ONCE to an offscreen canvas and
     cached; drawing is then a single drawImage call.                   */
  const cache = new WeakMap();

  function compile(grid, swaps) {
    let byGrid = cache.get(grid);
    if (!byGrid) cache.set(grid, (byGrid = new Map()));
    const key = swaps ? JSON.stringify(swaps) : "";
    let c = byGrid.get(key);
    if (c) return c;
    const w = grid.reduce((m, r) => Math.max(m, r.length), 0);
    c = document.createElement("canvas");
    c.width = Math.max(1, w);
    c.height = Math.max(1, grid.length);
    const x = c.getContext("2d");
    for (let row = 0; row < grid.length; row++) {
      for (let col = 0; col < grid[row].length; col++) {
        let ch = grid[row][col];
        if (swaps && swaps[ch]) ch = swaps[ch];
        const color = PALETTE[ch];
        if (!color) continue;
        x.fillStyle = color;
        x.fillRect(col, row, 1, 1);
      }
    }
    byGrid.set(key, c);
    return c;
  }

  /* draw(ctx, grid, x, y, {swaps, flip}) — positions are snapped to the
     pixel grid so nothing ever lands on a half pixel. */
  function draw(ctx, grid, x, y, opts) {
    const c = compile(grid, opts && opts.swaps);
    const dx = Math.round(x), dy = Math.round(y);
    if (opts && opts.flip) {
      ctx.save();
      ctx.translate(dx + c.width, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(c, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(c, dx, dy);
    }
  }

  /* Sanity check for hand-edited grids: every row must be the same width.
     Packs run their own sprites through it (see packs.js). */
  function validateSprites(owner, sprites) {
    const check = (name, g) => {
      if (!Array.isArray(g) || typeof g[0] !== "string") return;
      const w = g[0].length;
      g.forEach((r, i) => {
        if (r.length !== w) console.warn(`sprite ${owner}.${name} row ${i} is ${r.length} wide, expected ${w}`);
      });
    };
    for (const [name, v] of Object.entries(sprites)) {
      if (Array.isArray(v) && Array.isArray(v[0])) v.forEach((g, i) => check(`${name}[${i}]`, g));
      else if (Array.isArray(v)) check(name, v);
      else for (const [k, g] of Object.entries(v)) check(`${name}.${k}`, g);
    }
  }
  validateSprites("core", SPRITES);

  Object.assign(HB, {
    PALETTE, BALLOON_RAMPS, FIRE_RAMPS, CONFETTI, SPRITES,
    compileSprite: compile, draw, validateSprites, buildTable,
  });
})(window.HB);
