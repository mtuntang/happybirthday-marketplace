/* ==========================================================================
   3x5 BITMAP FONT
   In-canvas text is drawn from these glyphs so it lands exactly on the
   pixel grid (a web font would be anti-aliased and blurry when scaled).
   Unknown characters render as a blank. Lowercase is folded to uppercase.
   Accented capitals (Latin-1 and Latin Extended-A letters of the European
   languages, plus Romanian S/T with comma) draw their mark in 2 rows above the
   letter or 1 row below it. The letter itself keeps its 5 rows at the same y, so
   text with no accent is drawn exactly as before; see `extent` for the rows a
   caller must leave free.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const G = {
    A: [".#.", "#.#", "###", "#.#", "#.#"],
    B: ["##.", "#.#", "##.", "#.#", "##."],
    C: [".##", "#..", "#..", "#..", ".##"],
    D: ["##.", "#.#", "#.#", "#.#", "##."],
    E: ["###", "#..", "##.", "#..", "###"],
    F: ["###", "#..", "##.", "#..", "#.."],
    G: [".##", "#..", "#.#", "#.#", ".##"],
    H: ["#.#", "#.#", "###", "#.#", "#.#"],
    I: ["###", ".#.", ".#.", ".#.", "###"],
    J: ["..#", "..#", "..#", "#.#", ".#."],
    K: ["#.#", "#.#", "##.", "#.#", "#.#"],
    L: ["#..", "#..", "#..", "#..", "###"],
    M: ["#.#", "###", "###", "#.#", "#.#"],
    N: ["##.", "#.#", "#.#", "#.#", "#.#"],
    O: [".#.", "#.#", "#.#", "#.#", ".#."],
    P: ["##.", "#.#", "##.", "#..", "#.."],
    Q: [".#.", "#.#", "#.#", "##.", ".##"],
    R: ["##.", "#.#", "##.", "#.#", "#.#"],
    S: [".##", "#..", ".#.", "..#", "##."],
    T: ["###", ".#.", ".#.", ".#.", ".#."],
    U: ["#.#", "#.#", "#.#", "#.#", "###"],
    V: ["#.#", "#.#", "#.#", "#.#", ".#."],
    W: ["#.#", "#.#", "###", "###", "#.#"],
    X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
    Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
    Z: ["###", "..#", ".#.", "#..", "###"],
    0: ["###", "#.#", "#.#", "#.#", "###"],
    1: [".#.", "##.", ".#.", ".#.", "###"],
    2: ["##.", "..#", ".#.", "#..", "###"],
    3: ["##.", "..#", ".#.", "..#", "##."],
    4: ["#.#", "#.#", "###", "..#", "..#"],
    5: ["###", "#..", "##.", "..#", "##."],
    6: [".##", "#..", "###", "#.#", "###"],
    7: ["###", "..#", ".#.", ".#.", ".#."],
    8: ["###", "#.#", "###", "#.#", "###"],
    9: ["###", "#.#", "###", "..#", "##."],
    "!": [".#.", ".#.", ".#.", "...", ".#."],
    "?": ["##.", "..#", ".#.", "...", ".#."],
    ".": ["...", "...", "...", "...", ".#."],
    ",": ["...", "...", "...", ".#.", "#.."],
    "'": [".#.", ".#.", "...", "...", "..."],
    "-": ["...", "...", "###", "...", "..."],
    "+": ["...", ".#.", "###", ".#.", "..."],
    ":": ["...", ".#.", "...", ".#.", "..."],
    "/": ["..#", "..#", ".#.", "#..", "#.."],
    "&": [".#.", "#.#", ".#.", "#.#", ".##"],
    "*": [".#.", "###", ".#.", "#.#", "..."], // star
    "♥": ["#.#", "###", "###", ".#.", "..."],
    " ": ["...", "...", "...", "...", "..."],
    // Letters that are their own shape: the stroke, hook or ligature is part of the 5 rows.
    "Æ": [".##", "#.#", "###", "#.#", "#.#"],
    "Œ": [".##", "#.#", "##.", "#.#", ".##"],
    "Ð": ["##.", "#.#", "###", "#.#", "##."],
    "Đ": ["##.", "#.#", "###", "#.#", "##."],
    "Ø": [".##", "#.#", "###", "#.#", "##."],
    "Þ": ["#..", "###", "#.#", "###", "#.."],
    "ß": [".##", "#.#", "##.", "#.#", "#.."],
    "Ł": ["#..", "#.#", "##.", "#..", "###"],
    "Ľ": ["#.#", "#..", "#..", "#..", "###"],
  };

  /* A letter with a mark is its base letter plus a mark; both are listed here so the table cannot drift from the
     letters. Each pair is "accented letters", "their base letters", in the same order. */
  const MARKS = {
    up: {
      acute: ["..#", ".#."], grave: ["#..", ".#."], circumflex: [".#.", "#.#"], diaeresis: ["...", "#.#"],
      tilde: [".##", "##."], ring: ["###", "#.#"], caron: ["#.#", ".#."], breve: ["#.#", "###"],
      dot: ["...", ".#."], doubleAcute: ["#.#", "#.#"],
    },
    down: { cedilla: [".#."], comma: ["#.."], ogonek: ["..#"] },
  };
  const COMPOSED = {
    acute: ["ÁÉÍÓÚÝĆĹŃŔŚŹ", "AEIOUYCLNRSZ"],
    grave: ["ÀÈÌÒÙ", "AEIOU"],
    circumflex: ["ÂÊÎÔÛ", "AEIOU"],
    diaeresis: ["ÄËÏÖÜŸ", "AEIOUY"],
    tilde: ["ÃÑÕ", "ANO"],
    ring: ["ÅŮ", "AU"],
    caron: ["ČĎĚŇŘŠŤŽ", "CDENRSTZ"],
    breve: ["ĂĞ", "AG"],
    dot: ["Żİ", "ZI"],
    doubleAcute: ["ŐŰ", "OU"],
    cedilla: ["ÇŞŢ", "CST"],
    comma: ["ȘȚ", "ST"],
    ogonek: ["ĄĘ", "AE"],
  };
  const M = {}; // letter -> { up: rows | null, down: rows | null }
  for (const [name, [accented, bases]] of Object.entries(COMPOSED)) {
    const side = MARKS.up[name] ? "up" : "down";
    [...accented].forEach((ch, i) => {
      G[ch] = G[bases[i]];
      M[ch] = { up: null, down: null, [side]: MARKS[side][name] };
    });
  }
  const MARK_ROWS = 2, GAP_ROWS = 1, DOWN_ROWS = 1; // an accent is 2 rows over 1 clear row; a hook is 1 row under the foot
  const UP_ROWS = MARK_ROWS + GAP_ROWS;

  /* The one place text is normalised before it is measured, checked or drawn: composed (NFC) form, so "e" + a
     combining accent is the same one letter as "é", then upper case. A letter whose upper case is not one
     letter ("ß" is "SS", "ﬁ" is "FI") stays as it is, so a string never grows when it is drawn and a count of
     characters stays a count of glyphs. "ı" becomes "I" and "i" becomes "I" (no language is assumed: type "İ"
     for the Turkish dotted capital). */
  function fold(str) {
    return [...String(str).normalize("NFC")].map((ch) => {
      const up = ch.toUpperCase();
      return [...up].length === 1 ? up : ch;
    }).join("");
  }

  /* Can this string be drawn with the font? (used for names) */
  function supports(str) {
    return [...fold(str)].every((ch) => G[ch]);
  }

  function measure(str, scale = 1) {
    const n = [...fold(str)].length;
    return n ? (n * 4 - 1) * scale : 0;
  }

  /* The pixels a string needs above the top of its capitals and below their foot, at `scale` (outline not counted).
     0 and 0 for text with no accent. A caller that boxes text (a bubble, a banner) makes room for these. */
  function extent(str, scale = 1) {
    const chars = [...fold(str)];
    return {
      up: chars.some((ch) => M[ch] && M[ch].up) ? UP_ROWS * scale : 0,
      down: chars.some((ch) => M[ch] && M[ch].down) ? DOWN_ROWS * scale : 0,
    };
  }

  /* A name made safe for a file name: letters of any language, digits, _ and -. */
  function fileSafe(str) {
    return String(str).normalize("NFC").replace(/[^\p{L}\p{N}_-]+/gu, "");
  }

  /* Render a string once to an offscreen canvas (with optional 1px outline),
     cached by its parameters. The canvas has `up` extra rows over the capitals only when the string needs them. */
  const cache = new Map();
  function bake(str, color, scale, outline) {
    const key = `${str}|${color}|${scale}|${outline}`;
    let c = cache.get(key);
    if (c) return c;
    if (cache.size > 300) cache.clear();
    const chars = [...fold(str)];
    const pad = outline ? 1 : 0;
    const ext = extent(str, scale);
    c = document.createElement("canvas");
    c.width = Math.max(1, measure(str, scale) + pad * 2);
    c.height = ext.up + 5 * scale + ext.down + pad * 2;
    c.up = ext.up; // px between the canvas top and the capitals' top, outline excluded
    const x = c.getContext("2d");
    const P = HB.PALETTE;
    const paint = (fill, ox, oy) => {
      x.fillStyle = fill;
      const row = (g, i, r0, n) => {
        for (let r = 0; r < n; r++)
          for (let q = 0; q < 3; q++)
            if (g[r][q] === "#")
              x.fillRect(pad + ox + (i * 4 + q) * scale, pad + oy + (r0 + r) * scale, scale, scale);
      };
      const upR = ext.up / scale; // rows over the capitals
      chars.forEach((ch, i) => {
        row(G[ch] || G[" "], i, upR, 5);
        const m = M[ch];
        if (m && m.up) row(m.up, i, 0, MARK_ROWS);
        if (m && m.down) row(m.down, i, upR + 5, DOWN_ROWS);
      });
    };
    if (outline) {
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]])
        paint(P[outline] || outline, ox, oy);
    }
    paint(P[color] || color, 0, 0);
    cache.set(key, c);
    return c;
  }

  /* text(ctx, str, x, y, {color, scale, outline, align}). `y` is the top of the capitals, so an accent is drawn above it. */
  function text(ctx, str, x, y, opts = {}) {
    const { color = "W", scale = 1, outline = "K", align = "left" } = opts;
    const c = bake(str, color, scale, outline);
    let dx = x - (outline ? 1 : 0);
    if (align === "center") dx = x - c.width / 2;
    else if (align === "right") dx = x - c.width + (outline ? 1 : 0);
    ctx.drawImage(c, Math.round(dx), Math.round(y - (outline ? 1 : 0)) - c.up);
  }

  HB.font = { glyphs: G, marks: M, text, measure, supports, extent, fold, fileSafe };
})(window.HB);
