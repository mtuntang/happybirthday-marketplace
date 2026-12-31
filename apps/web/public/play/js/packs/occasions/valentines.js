window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const blank = (w, h) => Array.from({ length: h }, () => Array(w).fill("."));
  const rows = (g) => g.map((r) => r.join(""));
  const stamp = (g, sprite, x, y) => sprite.forEach((row, r) => [...row].forEach((c, i) => { if (c !== "." && g[y + r] && x + i >= 0 && x + i < g[0].length) g[y + r][x + i] = c; }));
  const outline = (g) => g.map((row, y) => row.map((c, x) => {
    if (c !== ".") return c;
    return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => { const n = g[y + dy] && g[y + dy][x + dx]; return n && n !== "." && n !== "K"; }) ? "K" : ".";
  }));

  const BOX_W = 36, HEART_H = 28, TRAY_H = 8;
  function buildHeartBox() {
    const w = 32, h = HEART_H, g = blank(w, h);
    const inside = (px, py, grow = 0) => {
      const x = ((px - (w - 1) / 2) / (13 - grow)), y = (14.2 - py) / (11.2 - grow);
      return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      g[y][x] = x + y * 0.7 > 35 ? "A" : "E";
    }
    for (const [x, y] of [[6, 7], [7, 6], [8, 5], [9, 5], [6, 8], [6, 9]]) g[y][x] = "W";
    for (const [x, y] of [[10, 5], [7, 7], [8, 6], [6, 10], [7, 8]]) g[y][x] = "p";
    stamp(g, ["WWW..pp.pp..W..W", ".W..pppppp..W..W".replace("pppppp", "pWpppp"), ".W..ppppppp.W..W".slice(0, 16), ".W...ppppp..W..W", ".W....ppp...W..W", "WWW....p.....WW."], 8, 9);
    return rows(outline(g));
  }
  function buildTray() {
    const g = blank(BOX_W, TRAY_H);
    const SWEETS = [["PPPP", "PWPP", "PPPK"], ["pppp", "pEpp", "pppm"], ["PPPP", "PYPY", "PPPK"], ["WWWW", "WmWm", "WWWg"]];
    for (let i = 0; i < 7; i++) stamp(g, SWEETS[i % 4], 2 + i * 5 - (i > 5 ? 1 : 0), 1);
    for (let x = 1; x < BOX_W - 1; x++) { g[4][x] = "Y"; g[5][x] = "E"; g[6][x] = x % 4 < 2 ? "A" : "E"; }
    for (let x = 0; x < BOX_W; x++) { g[7][x] = "K"; if (g[3][x] === ".") g[3][x] = "K"; }
    for (let y = 3; y < 8; y++) { g[y][0] = "K"; g[y][BOX_W - 1] = "K"; }
    return rows(outline(g));
  }
  const HEART_BOX = buildHeartBox(), TRAY = buildTray();

  const CANDLE = ["aW", "aa", "aW", "aa", "aW", "aa"];
  const FLAME = [
    [".Y..", ".YY.", ".WW.", "OWWO", ".OO."],
    ["..Y.", ".YY.", ".WW.", "OWWO", ".OO."],
    ["..Y.", ".YW.", ".WW.", "OYWO", ".OO."],
  ];

  const BOPPERS = [
    ".K.K.K.K.",
    "KEKEKEKEK",
    "KEpEKEpEK",
    ".KEK.KEK.",
    "..K...K..",
    "..K...K..",
    ".KmmpmmK.",
  ];
  const BOW = [
    "KKK..KKK",
    "KppKKppK",
    "KpmWWmpK",
    "KppKKppK",
    "KKK..KKK",
  ];
  const HEART_GLASSES = [
    ".KEKEK.KEKEK.",
    "KEWEEEKEWEEEK",
    "KEEEEEKEEEEEK",
    ".KEEAK.KEEAK.",
    "..KAK...KAK..",
    "...K.....K...",
  ];
  const centredOnEyes = () => {
    const { face, anchors } = HB.pack.character, [a, b] = face.eyes.xs;
    return Math.ceil((a + b + 1 - (HEART_GLASSES[0].length - 1)) / 2) - anchors.shades.x;
  };

  function buildWingedLetter() {
    const g = blank(38, 16);
    for (let y = 5; y < 15; y++) for (let x = 13; x < 36; x++) g[y][x] = y > 12 ? "g" : "W";
    for (let i = 0; i < 11; i++) { const y = 5 + Math.round(i * 0.55); g[y][13 + i] = "p"; g[y][35 - i] = "p"; }
    stamp(g, [".E.E.", "EpEEE", "EEEEA", ".EAA.", "..A.."], 24, 8);
    stamp(g, ["KKKKK.............", "KCCCCKKK..........", ".KWWWCCCKK........", "..KWWWWWCCKK......", ".KKKWWWWWWCCK.....", ".KCCWWWWWWWWCK....", "..KWWWWWWWWWWCK...", "...KKWWWWWWWWWK...", ".....KgWWWWWWWK...", "......KKggWWWK....", "........KKKKK....."], 4, 0);
    const out = outline(g);
    for (let x = 0; x < 13; x++) out[8][x] = out[8][x] === "." ? "K" : out[8][x];
    return rows(out);
  }
  const WINGED_LETTER = buildWingedLetter();

  const MAILBOX = [
    "...KKKKKKKK...",
    "..KEEEEEEEAK..",
    ".KEpEEEEEEEAK.",
    ".KpEEWEWEEEAKK",
    ".KEEWWWWWEEAKY",
    ".KEEWWWWWEEAKY",
    ".KEEEWWWEEEAKO",
    ".KEEEEWEEEEAKK",
    ".KEEEEEEEEEAK.",
    ".KKKKKKKKKKKK.",
    ".....KWgK.....",
    ".....KWgK.....",
    ".....KWgK.....",
    ".....KWgK.....",
    ".....KWgK.....",
    "....KKKKKK....",
  ];
  const LETTER = [
    "KKKKKKKKKKK",
    "KpWWWWWWWpK",
    "KWpWEWEWpWK",
    "KWWpEEEpWWK",
    "KWWWWEWWWWK",
    "KWWWWWWWWgK",
    "KKKKKKKKKKK",
  ];
  const HEART = [
    ".KKK.KKK.",
    "KpWpKpppK",
    "KpWppppmK",
    "KpppppmmK",
    ".KpppmmK.",
    "..KpmmK..",
    "...KmK...",
    "....K....",
  ];
  const TARGET_HEART = [
    ".KKKK.KKKK.",
    "KEEEEKEEEEK",
    "KEpWWWWWpEK",
    "KEWWAAAWWEK",
    "KEWWAYAWWEK",
    ".KEWWAWWEK.",
    "..KEWWWEK..",
    "...KEWEK...",
    "....KEK....",
    ".....K.....",
  ];
  const BOWSTAND = [
    "......KKK......",
    "...KKKYYYKKK...",
    "..KYYOKKKOYYK..",
    ".KYOKK...KKOYK.",
    "KYOK.......KOYK",
    "KYK.........KYK",
    "KWWKK.....KKWWK",
    ".KKWWKK.KKWWKK.",
    "...KKWWKWWKK...",
    ".....KKWKK.....",
    "......KPK......",
    "......KPK......",
    "......KPK......",
    "....KKPPPKK....",
    "....KKKKKKK....",
  ];
  const ARROW = [".E.E.", "EpEEE", ".EEE.", "..E..", "..W..", "..W..", "..W..", "..W..", ".pWp.", ".p.p."];

  const NOTES = [523, 659, 784, 1047, 1319];
  const chime = (sfx, list, gap = 0.08, vol = 0.12) => sfx.play(list.map((freq, i) => ({ freq, dur: 0.28, type: "triangle", vol, at: i * gap })));

  const ASK = HB.spec.wording === "ask";
  const pick = (ask, happy) => (ASK ? ask : happy);
  const WORDS = pick(["BE MINE", "U + ME", "CUTIE", "HUG ME", "XOXO"], ["LOVE YOU!", "HUG ME", "SO LOVED", "BEST EVER", "XOXO"]);
  function loveMail(env) {
    const { REDUCED, draw, dot, inBox, sfx, hearts, burst, hero, unlock, state, FEET } = env;
    const box = () => ({ x: 5, y: FEET - MAILBOX.length + 1 });
    const spots = () => [0.36, 0.52, 0.28, 0.46, 0.4].map((f) => Math.round(env.LW * f));
    let sent = 0, letter = null, shake = 0;
    return {
      click(x, y) {
        const b = box();
        if (letter || sent >= WORDS.length || !inBox(x, y, b.x - 2, b.y - 3, 18, 21)) return false;
        letter = { t: 0, x0: b.x + 2, y0: b.y + 2, x1: spots()[sent], state: "fly", wait: 0 };
        shake = 0.3;
        sfx.play([{ freq: 330, dur: 0.06, type: "square", vol: 0.05 }, { freq: 660, dur: 0.1, type: "triangle", vol: 0.1, at: 0.06 }]);
        return true;
      },
      update(dt) {
        shake = Math.max(0, shake - dt);
        if (!letter) return;
        letter.t += dt;
        if (letter.state === "fly" && (REDUCED || letter.t > 1)) { letter.state = "wait"; letter.t = 0; }
        if (letter.state !== "wait") return;
        hero.busy(2);
        const want = letter.x1 - hero.width / 2 + 5;
        if (Math.abs(hero.x - want) > 3 && letter.t < 6) { if (hero.state !== "jump") hero.walkTo(want, true); return; }
        hero.say(WORDS[sent], 1.8);
        hearts(letter.x1 + 5, FEET - 16, 4);
        burst(letter.x1 + 5, FEET - 8, 10, { colors: ["p", "E", "W"], min: 8, max: 26, up: 24 });
        chime(sfx, [NOTES[sent % 5], NOTES[(sent + 2) % 5]]);
        letter = null;
        sent++;
        if (sent === WORDS.length) { chime(sfx, NOTES, 0.09); hero.jump(); unlock("mail"); }
      },
      drawMid(ctx) {
        const b = box(), dx = shake > 0 && !REDUCED ? Math.round(Math.sin(shake * 60)) : 0;
        draw(ctx, MAILBOX, b.x + dx, b.y);
        if (!letter && sent < WORDS.length) {
          draw(ctx, LETTER.slice(0, 4), b.x + 2, b.y - 3 - (REDUCED ? 0 : Math.floor(env.beat(2, 2)) & 1));
          if (REDUCED || Math.floor(env.beat(2, 2)) & 1) { dot(ctx, b.x - 1, b.y - 3, "Y"); dot(ctx, b.x + 14, b.y - 5, "W"); }
        }
      },
      drawFront(ctx) {
        if (!letter) return;
        const u = letter.state === "fly" ? Math.min(1, letter.t) : 1;
        draw(ctx, LETTER, letter.x0 + (letter.x1 - letter.x0) * u, letter.y0 + (FEET - 6 - letter.y0) * u - Math.sin(u * Math.PI) * 26);
      },
      progress: () => [sent, WORDS.length],
      next() { return letter || sent >= WORDS.length ? null : [box().x + 7, box().y + 5]; },
    };
  }

  const SHOTS = 3;
  function cupidsBow(env) {
    const { REDUCED, draw, dot, inBox, sfx, hearts, burst, unlock, state, hero, FEET } = env;
    const bx = () => Math.round(env.LW / 2) - 7, by = () => FEET - BOWSTAND.length + 1;
    const SPOT = [[0.47, 24], [0.66, 32], [0.52, 45]];
    const target = (k) => {
      const [f, y] = SPOT[k];
      return { x: Math.round(env.LW * f + (REDUCED ? 0 : Math.sin(env.beat(0.9, env.TAU) + k) * 7)), y: Math.round(y + (REDUCED ? 0 : Math.sin(env.beat(1.4, env.TAU) + k) * 2)) };
    };
    let hits = 0, shot = null, glow = -1;
    return {
      click(x, y) {
        if (shot || hits >= SHOTS || !inBox(x, y, bx() - 2, by() - 8, 19, 24)) return false;
        shot = { t: 0 };
        sfx.play([{ freq: 220, dur: 0.12, type: "sawtooth", vol: 0.05, slide: 500 }, { noise: true, freq: 2400, dur: 0.16, vol: 0.05, q: 1.2 }]);
        return true;
      },
      update(dt) {
        if (glow >= 0) glow += dt;
        if (!shot) return;
        shot.t += dt;
        if (shot.t < 0.5) return;
        const g = target(hits);
        burst(g.x + 5, g.y + 5, 22, { colors: ["E", "p", "W", "Y"], min: 14, max: 44, up: 8 });
        hearts(g.x + 5, g.y + 6, 4);
        chime(sfx, [NOTES[hits], NOTES[hits + 1], NOTES[hits + 2]]);
        shot = null;
        hits++;
        if (hits === SHOTS) { glow = 0; hero.jump(); unlock("cupid"); }
      },
      drawBack(ctx) {
        for (let k = hits; k < SHOTS; k++) { const g = target(k); draw(ctx, TARGET_HEART, g.x, g.y); }
        if (glow < 0) return;
        const cx = env.LW * 0.68, n = 26;
        for (let i = 0; i < n; i++) {
          if (!REDUCED && i / n > glow / 1.2) break;
          const a = (i / n) * Math.PI * 2, x = cx + 17 * Math.sin(a) ** 3, y = 30 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
          const on = REDUCED || (Math.floor(env.beat(3, 4)) + i) % 4 !== 0;
          dot(ctx, x, y, on ? "W" : "p"); dot(ctx, x + 1, y, on ? "p" : "m"); dot(ctx, x, y + 1, on ? "p" : "m");
        }
      },
      drawMid(ctx) {
        draw(ctx, BOWSTAND, bx(), by());
        if (!shot && hits < SHOTS) draw(ctx, ARROW, bx() + 5, by() - 2 - (REDUCED ? 0 : Math.floor(env.beat(1.6, 2)) & 1));
      },
      drawFront(ctx) {
        if (!shot) return;
        const g = target(hits), u = shot.t / 0.5;
        draw(ctx, ARROW, bx() + 5 + (g.x + 3 - bx() - 5) * u, by() - 2 + (g.y - by() + 2) * u);
      },
      progress: () => [hits, SHOTS],
      next() { return shot || hits >= SHOTS ? null : [bx() + 7, by() + 6]; },
    };
  }

  HB.valentinesKit = (env) => {
    const { hero, clamp, REDUCED, state, draw, dot } = env;
    let timers = [], spots = null, run = true, nudge = 0;
    const pn = () => (env.partner && env.partner.present ? env.partner : null);
    const fit = (x) => clamp(x, 2, env.LW - hero.width - 2);
    const at = (pet, x) => pet.state === "idle" && Math.abs(pet.x - x) < 3;
    const { sprites, anchors, partnerCoat } = HB.pack.character, coat = { ...HB.DEFAULT_PARTNER_COAT, ...partnerCoat };
    const wears = (hat) => (hat ? [[hat.sprite, anchors[hat.anchor].x, anchors[hat.anchor].y]] : []);
    return {
      pn,
      outline: (sprite) => rows(outline(sprite.map((r) => [...r]))),
      glint(ctx, x, y) { if (REDUCED || Math.floor(env.beat(1.5, 3)) % 3 === 0) { dot(ctx, x, y, "Y"); dot(ctx, x - 1, y, "W"); dot(ctx, x + 1, y, "W"); dot(ctx, x, y - 1, "W"); dot(ctx, x, y + 1, "W"); } },
      drawPet(ctx, isPartner, x, feet, facing) {
        const pack = HB.pack.occasion, top = feet - HB.pack.character.height, swaps = isPartner ? coat : undefined;
        for (const [sprite, dx, dy] of [[sprites.body, 0, 0], [sprites.legs.stand, 0, anchors.legs.y], [sprites.tail[0], anchors.tail.x, anchors.tail.y]])
          draw(ctx, sprite, x + (facing < 0 ? hero.width - dx - sprite[0].length : dx), top + dy, { swaps, flip: facing < 0 });
        for (const [sprite, dx, dy] of wears(isPartner ? pack.partnerHat : pack.hat)) draw(ctx, sprite, x + (facing < 0 ? hero.width - dx - sprite[0].length : dx), top + dy, { flip: facing < 0 });
      },
      after: (seconds, fn) => timers.push({ seconds, fn }),
      tune: (notes, { gap = 0.16, type = "triangle", vol = 0.09, dur = 0.22 } = {}) => env.sfx.play(notes.map((freq, i) => ({ freq, dur, type, vol, at: i * gap })).filter((n) => n.freq)),
      seat(heroX, partnerX, fast = true) { spots = [fit(heroX), fit(partnerX)]; run = fast; nudge = 0; },
      seated() { const p = pn(); return !!(spots && p && at(hero, spots[0]) && at(p, spots[1])); },
      release() { spots = null; timers = []; hero.busy(0); const p = pn(); if (p) p.busy(0); },
      tick(dt) {
        const due = timers.filter((t) => (t.seconds -= dt) <= 0);
        timers = timers.filter((t) => !due.includes(t));
        for (const t of due) t.fn();
        const p = pn();
        if (!spots || !p) return;
        hero.busy(2); p.busy(2);
        nudge -= dt;
        const send = nudge <= 0;
        if (send) nudge = 0.3;
        [hero, p].forEach((pet, i) => {
          if (at(pet, spots[i])) pet.face(i ? -1 : 1);
          else if (send && pet === hero && pet.state === "sleep") pet.jump();
          else if (send && pet.state !== "jump") pet.walkTo(spots[i], run);
        });
      },
    };
  };

  const up = (s) => s.toUpperCase();

  const SCALE = ["C", "Cs", "D", "Eb", "E", "F", "Fs", "G", "Ab", "A", "Bb", "B"];
  const PITCHES = Object.fromEntries([2, 3, 4, 5, 6].flatMap((octave) => SCALE.map((n, i) => [n + octave, Math.round(440 * 2 ** (octave - 4 + (i - 9) / 12) * 10) / 10])));
  /* An original love theme in 6/8, one eighth per beat: I-iii-IV-Vsus, then vi up to the high C,
     IV-V, and IV turning minor (the sigh) before home. The music box and the harmony join at the climax. */
  const bar = (...notes) => notes.map((n) => [n, 1]);
  const run = (...notes) => notes.map((n) => [n, 0.25]);
  const MELODY = [
    ["G4", 2], ["Bb4", 1], ["Eb5", 3],
    ["D5", 2], ["C5", 1], ["Bb4", 3],
    ["C5", 2], ["Eb5", 1], ["Ab5", 3],
    ["G5", 2], ["F5", 1], ["Eb5", 1], ["D5", 2],
    ["Eb5", 1], ["G5", 1], ["C6", 3], ["Bb5", 1],
    ["Ab5", 2], ["G5", 1], ["F5", 2], ["D5", 1],
    ["Eb5", 2], ["C5", 1], ["Eb5", 1], ["B4", 2],
    ["Bb4", 2], ["Eb5", 6],
  ];
  const SONG = {
    beat: 0.34,
    notes: PITCHES,
    melody: MELODY,
    voices: [
      { type: "square", vol: 0.042 },
      { type: "triangle", vol: 0.085 },
      { type: "triangle", vol: 0.049, pitch: 2, line: [[null, 24], ...MELODY.slice(13)] },
      { type: "square", vol: 0.025, line: [
        [null, 24],
        ["C5", 1], ["Eb5", 1], ["G5", 3], ["G5", 1],
        ["Eb5", 2], ["Eb5", 1], ["D5", 2], ["Bb4", 1],
        ["C5", 2], ["Ab4", 1], ["B4", 1], ["Ab4", 2],
        ["G4", 2], ["G4", 6],
      ] },
      { type: "triangle", vol: 0.155, line: [
        ["Eb3", 3], ["Bb2", 3], ["G2", 3], ["D3", 3], ["Ab2", 3], ["Eb3", 3], ["Bb2", 3], ["F3", 3],
        ["C3", 3], ["G2", 3], ["Ab2", 3], ["Bb2", 3], ["Ab2", 3], ["Ab2", 3], [["Eb2", "Eb3"], 8],
      ] },
      { type: "triangle", vol: 0.049, line: [
        ...bar(null, "Bb3", "Eb4", "G4", "Eb4", "Bb3"),
        ...bar(null, "Bb3", "D4", "G4", "D4", "Bb3"),
        ...bar(null, "C4", "Eb4", "Ab4", "Eb4", "C4"),
        ...bar(null, "Bb3", "Eb4", "F4", "D4", "Bb3"),
        ...bar(null, "C4", "Eb4", "G4", "Eb4", "C4"),
        ...bar(null, "C4", "Eb4", null, "D4", "F4"),
        ...bar(null, "C4", "Eb4", null, "B3", "Eb4"),
        ...bar(null, "Bb3", "Eb4", "G4", "Bb4"), [["G3", "Bb3", "Eb4", "F4"], 3],
      ] },
      { type: "triangle", vol: 0.032, line: [
        [null, 22], ...run("Bb4", "C5", "D5", "Eb5", "F5", "G5", "Bb5", "C6"),
        [null, 20], [null, 0.5], ...run("Bb5", "Eb6"), [null, 0.5], ...run("G6", "Bb6"), [["Eb6", "G6"], 4],
      ] },
    ],
  };

  const AIRMAIL = {
    sprite: WINGED_LETTER, w: 38, h: 16,
    tow: { y: 8, bannerY: 3, rope: "D" },
    nozzle: { y: 9 },
    trail: ["p", "W", "E", "p", "W"],
    flame: ["W", "p", "p", "E", "m"],
    banner: { edge: "K", fill: "E", trim: "p", ink: "W" },
    sound: { noise: { from: 1800, to: 700, q: 0.8, peak: 0.16 }, tone: { freq: 520, type: "triangle", vol: 0.04, slide: 180 } },
    words: {
      goal: { name: "AIRMAIL", desc: "Tap the flying love letter to make it loop" }, label: "A love letter with wings flies by", button: "Airmail flyby",
      hint: "Tap the flying letter for a loop!", call: "J calls the airmail",
    },
  };
  // a scenery where a winged letter makes no sense brings a flyer of its own (scenery.flyers)
  const flyer = () => HB.packs.sceneries[HB.spec.scenery]?.flyers?.valentines || AIRMAIL;

  const CUPID = {
    goal: () => ({ name: "CUPID'S BOW", desc: `Shoot ${SHOTS} hearts out of the sky` }), create: cupidsBow,
    prop: "a golden bow with a heart arrow", hints: ["Tap the bow to shoot a heart"],
  };
  // a scenery where a bow makes no sense brings a game of its own (scenery.games)
  const cupid = () => HB.packs.sceneries[HB.spec.scenery]?.games?.valentines?.cupid || CUPID;

  HB.packs.occasions.valentines = {
    id: "valentines",
    palette: { E: "#d92b45", A: "#971f47" },
    page: { bg: "#ffb9a8", check: "rgba(255, 250, 242, 0.34)" },
    partner: true,
    partnerHat: { sprite: BOW, anchor: "crown" },
    giftOffsetY: 10,
    intent: { tone: "cozy", pace: 0.8 },
    goals: ["wish", "pet", "gifts", "mail", "cupid", "trick", "topgun"],
    games: {
      mail: { goal: (c) => ({ name: "LOVE MAIL", desc: `Tap the mailbox. The ${c.noun} opens ${WORDS.length} love letters` }), create: loveMail },
      get cupid() { return cupid(); },
    },
    sprites: { hat: BOPPERS, crown: HEART_GLASSES, candle: CANDLE, flame: FLAME, cake: HEART_BOX, plate: TRAY, flyer: WINGED_LETTER, table: HB.buildTable("E"), mailbox: MAILBOX, letter: LETTER },
    print: { stickers: [{ sprite: HEART }, { sprite: LETTER }, { sprite: HEART, swaps: { p: "E", m: "P" } }] },
    hat: { sprite: BOPPERS, anchor: "hat" },

    centerpiece: {
      layout(table) {
        const tray = { x: table.x, y: table.y - TRAY_H + 1 };
        const heart = { x: table.x + 2, y: tray.y - HEART_H + 5 };
        return { anchor: heart, parts: [{ sprite: HEART_BOX, ...heart }, { sprite: TRAY, ...tray }] };
      },
      hit: { x: -1, y: 0, w: 34, h: HEART_H + TRAY_H },
      candles: (_, anchor) => [[1, "p"], [6, "Y"], [24, "Y"], [29, "p"]].map(([dx, color]) => ({ kind: "stick", x: anchor.x + dx, y: anchor.y + HEART_H - 7, w: 2, color, lit: true })),
    },

    gifts: [
      { kind: "treat", swaps: { a: "P", b: "D", c: "g", r: "p", s: "m" }, x: (table) => table.x + 13, text: (c) => `A ${c.treatName}!`, color: "W" },
      { kind: "hat", swaps: { a: "m", b: "E", c: "p", r: "W", s: "g" }, x: (table) => table.x - 1, hat: { sprite: HEART_GLASSES, anchor: "shades", get dx() { return centredOnEyes(); } }, text: () => "HEART EYES!", color: "p", worn: () => "LOOKING GOOD!" },
      { kind: "balloons", swaps: { a: "D", b: "W", c: "W", r: "E", s: "m" }, x: (table) => table.x + 27, text: () => "SURPRISE!", color: "p" },
    ],
    lockGift: { box: ["E", "p", "m"], dots: "W", ribbon: ["Y", "W", "O"] },

    get flyer() { return flyer(); },

    song: SONG,

    copy: {
      celebrate: pick("BE MY VALENTINE?", "HAPPY VALENTINE'S!"),
      relit: "STILL GLOWING!",
      allOut: "WISH MADE! RELIGHT?",
      centerpiecePokes: ["NOT YET!", "WISH FIRST!", "NO PEEKING"],
      barrelRoll: "SPECIAL DELIVERY!",
      flyerText: (name) => pick(name ? `BE MY VALENTINE ${name}!` : "BE MY VALENTINE!", name ? `HAPPY VALENTINE'S ${name}!` : "HAPPY VALENTINE'S!"),
      snapshotFile: pick("be-my-valentine", "happy-valentines"),
      wishes: (c, name) =>
        pick(
          ["BE MINE", "XOXO", "CUTIE", "HUGS!", "MY FAVORITE", c.voice.cheer, "SO SWEET", "U + ME", "SMOOCH!", "♥ ♥ ♥"],
          ["XOXO", "HUGS!", "SO LOVED", "MY FAVORITE", c.voice.cheer, "SO SWEET", "LOVE YOU!", "BEST EVER", "YOU RULE!", "♥ ♥ ♥"],
        ).concat(name ? [`HI ${name}!`, `${name} ♥`] : []),
      goals: (c, n, ballName) => ({
        wish: { name: "MAKE A WISH", desc: "Blow out all four candles" },
        pop: { name: "POP STAR", desc: `Pop ${n.pop} balloons` },
        pet: { name: `GOOD ${up(c.noun)}`, desc: `Pet the ${c.noun} ${n.pet} times` },
        gifts: { name: "UNWRAPPED", desc: "Open every present" },
        fw: { name: "SKY PAINTER", desc: `Launch ${n.fw} sky sparkles` },
        fetch: { name: "FETCH!", desc: `Throw the ${ballName} for the ${c.noun} ${n.fetch} times` },
        topgun: flyer().words.goal,
      }),
      startTitle: pick(["Be my", "Valentine!"], ["Happy", "Valentine's Day!"]),
      stageLabel: (c, s) =>
        `Pixel-art Valentine's party: ${c.look} wearing bouncy heart antennae, a big red heart-shaped chocolate box that says I love you, with four candles, a red mailbox, ${cupid().prop}, presents and ${s.label}. ` +
        `${flyer().words.label} towing a banner. Click things to interact; arrow keys walk the ${c.noun}, space jumps.`,
      get flyerButton() { return flyer().words.button; },
      goalsIntro: "Finish <b>all</b> the party goals to unlock a special Valentine's reward!",
      title: (name) => pick(name ? `Be my Valentine, ${name}!` : "Be my Valentine!", name ? `Happy Valentine's Day, ${name}!` : "Happy Valentine's Day!"),
      subtitle: () => "a little pixel party, made with love",
      collageTitle: (name) => pick(name ? `Be my Valentine, ${name} ♥` : "Be my Valentine ♥", name ? `Happy Valentine's, ${name} ♥` : "Happy Valentine's ♥"),
      cardMessage: (c) =>
        pick(
          `Roses are red, pixels are too. This whole little party is asking: will you be my Valentine? (the ${c.noun} helped)`,
          `Roses are red, pixels are too. This whole little party was made just for you (the ${c.noun} helped).`,
        ),
      cardFrom: (c) => `with love & ${c.sendoff}`,
      hints: (c, { coarse, ground, sceneryHint }) => [
        "Tap the mailbox to send a love letter",
        ...cupid().hints,
        `Tap the ${c.noun} for pets`,
        `Tap the ${ground} and the ${c.noun} ${c.moveVerb}`,
        c.trickHint(ground),
        "Open the presents!",
        "Blow out the candles and make a wish!",
        flyer().words.hint,
        ...(coarse ? ["Tap high in the sky for sparkles"] : [`Arrow keys walk the ${c.noun}, space jumps, ${flyer().words.call}`]),
        ...(sceneryHint ? [sceneryHint] : []),
        "Finish every party goal for a special reward",
      ],
      lock: {
        bubbles: (shortDate) =>
          pick(
            { wait: ["NOT YET!", `OPENS ${shortDate}!`, "NO PEEKING!", "SOON, CUTIE"], day: ["FOR YOU ♥", "USE THE KEY!", "WHO IS IT?", "KEY PLEASE!"] },
            { wait: ["NOT YET!", `OPENS ${shortDate}!`, "NO PEEKING!", "ALMOST TIME!"], day: ["FOR YOU ♥", "USE THE KEY!", "ONLY FOR YOU ♥", "KEY PLEASE!"] },
          ),
        msgs: (dateLabel) => ({
          wait: `THIS VALENTINE UNLOCKS ON <b>${dateLabel}</b> ♥`,
          day: pick(
            ["THIS VALENTINE IS FOR ONE <b>VERY CUTE PERSON</b>. IF THAT'S YOU, USE THE <b>KEY BOX</b> →", "SOMEONE LIKES YOU. WHO IS IT? FIND OUT WITH THE <b>KEY BOX</b> →"],
            ["THIS VALENTINE IS FOR ONE <b>VERY SPECIAL PERSON</b>. IF THAT'S YOU, USE THE <b>KEY BOX</b> →", "SOMEONE LOVES YOU ♥ OPEN IT WITH THE <b>KEY BOX</b> →"],
          ),
        }),
        bigDay: "IT'S VALENTINE'S DAY!",
        dayCount: pick("★ SOMEONE LIKES YOU ★", "★ SOMEONE LOVES YOU ★"),
        welcome: "HELLO, VALENTINE!",
        unwrapping: pick("<b>BE MY VALENTINE?</b> UNWRAPPING...", "<b>HAPPY VALENTINE'S DAY!</b> UNWRAPPING..."),
      },
    },
  };
})(window.HB);
