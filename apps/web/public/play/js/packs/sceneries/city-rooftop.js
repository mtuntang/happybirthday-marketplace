window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const pad = (sprite) => { const w = Math.max(...sprite.map((r) => r.length)); return sprite.map((r) => r.padEnd(w, ".")); };
  const CITY_HEART = [".KK.KK.", "KmpKpmK", "KmpppmK", ".KmpmK.", "..KmK..", "...K..."];
  const SKYSCRAPER = ["...K...", "..KYK..", "..KBK..", ".KBYBK.", ".KBBBK.", ".KYBYK.", ".KBBBK.", ".KBYBK.", ".KKKKK."];

  const WHALE = pad([
    "..K.K",
    ".KBKBK.....KKKKKKKKKKK",
    ".KBBBK..KKKSSSSSSSSSSSKKK",
    "..KBBK.KSSSSSSSCCSSSSSSSSKK",
    "..KBBBKSSSSSSSSSSSSSSSSSSSSK",
    "...KBBSSSSSSSSSSSSSSSSKKSSSSK",
    "...KBBBSSSSSSSSSSSSSSSKWSSSSK",
    "....KBBBSSSSSBBSSSSSSSSSSppSK",
    "....KBBBBWWWWKBBWWWWWWWWKKWK",
    ".....KKBWWWWWWKKWWWWWWWWWWK",
    ".......KKKWWWWWWWWWWWWKKK",
    "..........KKKKKKKKKKKK",
    "...........KOYOYOYOK",
    "............KKKKKKK",
  ]);
  const PIGEON = [
    pad(["....KKK.", "...KDDOK", "K.KDKDK.", "KgKggTK.", ".KggggK.", "..KKKK..", "..R.R..."]),
    pad(["........", "....KKK.", "K..KDDK.", "KgKggKOK", ".KgggTK.", "..KKKK..", "..R.R..."]),
  ];
  const PIGEON_FLY = [
    pad(["..KK....", ".KggK...", ".KgggKKK", "KggggDKO", ".KKKKKK."]),
    pad(["......K.", "K.KKKKDK", "KggggDKO", ".KgggKK.", "..KKK..."]),
  ];
  const RACCOON = pad([
    ".KK.....KK.",
    "KgPK.K.KPgK",
    "KgggKgKgggK",
    "KggggggggggK",
    "KWPPPgPPPWK",
    "KPPWKPKWPPK",
    "KWPPgggPPWK",
    ".KWWWKWWWK.",
    "..KKWWWKK..",
    ".KggKKKggK.",
  ].map((r) => r.slice(0, 11)));
  const PIZZA = pad(["KKKKKKK", "KOOOOOK", ".KYRYK.", ".KYYYK.", "..KRK..", "...K..."]);
  const SOCK = pad([".KKKK", ".KWWK", ".KRRK", ".KWWK", ".KRRK", ".KRRKKKK", ".KRRRRRRK", ".KKKKKKKK"]);
  const BOTTLE_CAP = pad([".KKKKK.", "KRWRWRK", "KRRRRRK", "KRWRWRK", ".KKKKK."]);
  const DUCK = pad(["..KKK", ".KYYYK", ".KYKYOOK", ".KYYYOOK", "..KYYK", ".KYYYYKK", "KYYYYYYYK", ".KKKKKKK"]);
  const LOOT = [
    { sprite: SOCK, name: "LOST SOCK", sound: [{ freq: 240, dur: 0.12, type: "triangle", vol: 0.08, slide: -90 }, { noise: true, freq: 900, dur: 0.1, vol: 0.06, q: 0.6 }] },
    { sprite: PIZZA, name: "PIZZA SLICE", sound: [{ freq: 330, dur: 0.07, type: "triangle", vol: 0.08, slide: 160 }, { freq: 440, dur: 0.09, type: "triangle", vol: 0.08, at: 0.08 }] },
    { sprite: BOTTLE_CAP, name: "BOTTLE CAP", sound: [{ freq: 2100, dur: 0.04, type: "square", vol: 0.04, slide: -900 }, { freq: 2500, dur: 0.04, type: "square", vol: 0.03, slide: -900, at: 0.07 }] },
    { sprite: DUCK, name: "RUBBER DUCK", sound: [{ freq: 900, dur: 0.06, type: "square", vol: 0.05, slide: 500 }, { freq: 1200, dur: 0.08, type: "square", vol: 0.04, slide: -300, at: 0.07 }] },
  ];

  function buildTank() {
    const g = [];
    for (const w of [3, 7, 11, 15, 19]) g.push(("K" + "a".repeat(w - 2) + "K").padStart((21 + w) / 2, ".").padEnd(21, "."));
    g.push("K".repeat(21));
    for (let y = 0; y < 11; y++) g.push(".K" + Array.from({ length: 17 }, (_, i) => (y === 1 || y === 9 ? "K" : i % 5 === 4 ? "b" : i > 13 ? "b" : "c")).join("") + "K.");
    g.push(".KKKKKKKKKKKKKKKKKKK.");
    for (let y = 0; y < 11; y++) g.push(Array.from({ length: 21 }, (_, x) => (x === 3 || x === 17 || Math.abs(x - 10) === Math.abs((y % 11) - 5) + 1 ? "K" : ".")).join(""));
    return g;
  }
  const TANK = buildTank();

  const FOXES = [
    pad(["", "O.O...p.p", "OOO...ppp", "OKO...pKp", "WOW...WpW", ".OOOOpppp", ".RRR.SSS", ".RRR.SSS", ".R.R.S.S"]),
    pad(["O.O", "OOO...p.p", "OKO...ppp", "WOW...pKp", ".OOO..WpW", ".RRROpppp", ".RRR.SSS", "..R..SSS", "......S.S"]),
  ];
  const BEAR = [
    pad(["", ".Z.Z", ".ZZZ", ".ZKZK", ".HZZ.YK", "ZZZZYK", "ZSSZY.YK", ".SSZYYYK", ".Z.Z"]),
    pad([".Z.Z", ".ZZZ", ".ZKZK", ".HZZ.YK", "ZZZZYK", "ZSSZY.YK", ".SSZYYYK", ".SSZ", ".Z.Z"]),
  ];
  const FROG = pad(["", "..WWW", ".WWWWW", ".GWWWG", ".GKGKG", ".GGGGG", ".WWWGGKKKKK", ".WWW..KPPK", ".WWW"]);
  const OWL = [
    pad(["", ".P...P..YYY", ".PPPPP.YYYYY", ".WKPKW...K", ".WWOWW...K", "PPPPPPP..K", "PRRWRRP..K", "PRRWRRP..K", ".OO.OO..KKK"]).map((r) => r.slice(0, 11)),
    pad(["", ".P...P..YYY", ".PPPPP.YYYYY", ".PKPKP...K", ".WWOWW...K", "PPPPPPP..K", "PRRWRRP..K", "PRWWRRP..K", ".OO.OO..KKK"]).map((r) => r.slice(0, 11)),
  ];
  const CAT = [
    pad(["", "", "..K.K", "..KKK", "..LKL", "..KKK...K", ".KKKKK..K", ".KKKKK.KK", ".KKKKKKK"]),
    pad(["", "", "..K.K", "..KKK", "..LKL", "..KKK", ".KKKKK.KK", ".KKKKK..KK", ".KKKKKKKK"]),
  ];
  const MICE = pad(["", "KKKKK", "KsssK.g.g", "KsssK.gggpp", "KKKKK.gKgpp", "..K...gggRR", ".KKK.RRRRRR", ".....RRRRRR", ".....K....K"]);

  const GARMENTS = {
    boxers: ["aaaaaaa", "aaWaWaa", "aaWWWaa", "aaaWaaa", "aaa.aaa", "aaa.aaa"],
    sock: [".bbb", ".WWW", ".bbb", "bbbb", "bbb."],
    shirt: ["cc.W.cc", "ccccccc", "ccccccc", ".ccccc.", ".ccWcc.", ".ccccc."],
    towel: ["ddddd", "dWdWd", "ddddd", "dWdWd", "ddddd", "W.W.W"],
  };

  const PICTURES = {
    heart: [".##...##.", "####.####", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."],
    cake: ["....#....", "....#....", "..#####..", "..#####..", ".#######.", "#########", "#.#.#.#.#", "#########"],
    tree: ["....#....", "...###...", "..#####..", "...###...", "..#####..", ".#######.", "#########", "....#...."],
  };

  const dusk = {
    sky0: "#10163f", sky1: "#1f2f7c", sky2: "#5a55b8", sky3: "#ff9d7a", star: "#e9f2ff", starDim: "#6f7fd0",
    far: "#37408f", farLit: "#ffcf70", mid: "#232a6b", midLit: "#ffb35e",
    tower: "#1a2059", towerEdge: "#6474d8", off: "#2b3380", lit: "#ffd45e",
    apt: "#c4574a", apt2: "#9a3d43", aptEdge: "#ff9a78", frame: "#fff0d2", room: "#ffd98a", room2: "#ffb870", tv: "#7fd0ff",
    brick: "#8a4a54", brick2: "#673643", cap: "#e8a58c", track: "#151a48", track2: "#4a57ad",
    deck: "#bd8059", deck2: "#a2694c", seam: "#7c4d3f", deckEdge: "#ffdca8", shadow: "#5a3835", pool: "#ffe9a8", spark: "#fff0d2",
    leaf: "#2fa36b", leaf2: "#1d7a58", tank0: "#6b4a5e", tank1: "#a86a5a", tank2: "#d8926a",
  };
  const MOODS = {
    default: { colors: dusk, bulbs: ["Y", "W"], wheel: ["R", "Y", "S", "G"], train: ["R", "m"], whale: null, flowers: ["p", "Y"], wash: ["S", "p", "Y", "G"], picture: "heart", pictureColor: "p", sign: "HELLO", signColor: "S" },
    birthday: { colors: { ...dusk, sky0: "#122268", sky1: "#1f55b5", sky2: "#3aa6e0", sky3: "#ffdf8a", far: "#2a62b4", mid: "#1d4490", tower: "#183a80", towerEdge: "#6fb0ff", off: "#2850a0" },
      bulbs: ["p", "Y", "S", "G", "O"], wheel: ["p", "Y", "G", "R"], train: ["Y", "O"], whale: null, flowers: ["p", "Y", "S"], wash: ["p", "Y", "S", "G"], picture: "cake", pictureColor: "Y", sign: "PARTY", signColor: "p" },
    christmas: { colors: { ...dusk, sky0: "#0a1c40", sky1: "#124a6e", sky2: "#23898c", sky3: "#ffdca0", far: "#1d5f78", mid: "#123f5c", tower: "#0f3350", towerEdge: "#5fb8b8", off: "#1f5068", cap: "#f4f8ff", deck: "#cfe0f6", deck2: "#adc6ea", seam: "#86a4d2", deckEdge: "#ffffff", shadow: "#587099" },
      bulbs: ["R", "Y", "G", "S"], wheel: ["R", "G", "Y", "W"], train: ["G", "T"], whale: { S: "R", B: "m", C: "p" }, flowers: ["R", "W"], wash: ["R", "G", "Y", "R"], picture: "tree", pictureColor: "G", sign: "JOY", signColor: "R" },
    anniversary: { colors: { ...dusk, sky0: "#22154f", sky1: "#51308f", sky2: "#b9589f", sky3: "#ffb67c", far: "#6a3f98", mid: "#43286f", tower: "#34205f", towerEdge: "#b085e0", off: "#4c3180", deck: "#5a6fb0", deck2: "#475a9a", seam: "#374880", deckEdge: "#c5d2ff", shadow: "#27346a" },
      bulbs: ["Y", "W"], wheel: ["Y", "W", "p", "D"], train: ["D", "P"], whale: { S: "D", B: "P", C: "g" }, flowers: ["W", "p"], wash: ["D", "p", "W", "Y"], picture: "heart", pictureColor: "Y", sign: "US", signColor: "Y" },
    valentines: { colors: { ...dusk },
      bulbs: ["R", "W", "Y", "W"], wheel: ["E", "W", "p", "Y"], train: ["E", "A"], whale: null, flowers: ["E", "W"], wash: ["E", "p", "S", "W"], picture: "heart", pictureColor: "R", sign: "LOVE", signColor: "R" },
  };
  const key = (mood, name) => `cr-${mood}-${name}`;
  const PALETTE = { Z: "#8a5a48", H: "#e0b088" };
  for (const [id, m] of Object.entries(MOODS)) for (const [name, hex] of Object.entries(m.colors)) PALETTE[key(id, name)] = hex;

  const COLS = 9, ROWS = 10, TOWER_W = COLS * 3 + 2;
  const APT_W = 46, WIN_W = 11, WIN_H = 10, APT_TOP = 52, CAP_Y = 88;

  HB.packs.sceneries["city-rooftop"] = {
    id: "city-rooftop",
    sprites: { whale: WHALE, tank: TANK, raccoon: RACCOON, pizza: PIZZA },
    print: { stickers: [{ sprite: CITY_HEART }, { sprite: SKYSCRAPER }] },
    moods: MOODS,
    palette: PALETTE,
    get lockColors() { const c = (MOODS[HB.spec.occasion] || MOODS.default).colors; return [c.sky0, c.sky1, c.sky2, c.deck]; },
    skyTop: key("default", "sky0"),
    label: "a rooftop garden in a lively city, with animal neighbors in their windows, a ferris wheel, a passing train and a whale-shaped blimp",
    ground: "rooftop",
    shadow: key("default", "shadow"),
    tapSpark: key("default", "spark"),
    hint: "Psst... say hi to all six neighbors",
    material: { id: "rooftop", prints: "none", fall: "bounce", sound: { lowpass: 6500, gain: 0.95 }, smoke: { kind: "smoke", colors: ["g", "W"] }, colors: ["H", "Z", "W"],
      dig(env) {
        const loot = env.pick(LOOT);
        return { sprite: loot.sprite, name: loot.name, sound: loot.sound };
      },
    },

    create(env) {
      const self = HB.packs.sceneries["city-rooftop"];
      const { draw, dot, seeded, REDUCED, state, sfx, inBox, hearts, burst, floatText } = env;
      const mood = MOODS[env.occasion] ? env.occasion : "default", M = MOODS[mood], C = (n) => key(mood, n);
      self.skyTop = C("sky0"); self.shadow = C("shadow"); self.tapSpark = C("spark");

      const near = document.createElement("canvas");
      const tower = { x: 0, y: 30 }, wheel = { x: 0, y: 57, r: 20, a: 0.2, spin: 0, held: false }, apt = { x: 0 }, tank = { x: 0, y: CAP_Y - TANK.length, wake: 0, taps: 0 };
      const whale = { x: 20, y: 18, spout: -1 }, train = { t: 10, toot: 0 }, coon = { x: 0, t: 6, up: 0, state: "hide" };
      const met = new Set(), busy = [0, 0, 0, 0, 0, 0], tones = (list, vol = 0.07, type = "triangle") => sfx.play(list.map(([freq, at, dur = 0.12]) => ({ freq, at, dur, type, vol })));
      let stars = [], pigeons = [], wash = null, planters = [], litT = -1, notes = [];
      const wireY = (x) => { const span = env.LW / 2, u = ((x % span) / span) * 2 - 1; return Math.round(3 + 8 * (1 - u * u)); };
      const windowLit = (() => { const r = seeded(77); return Array.from({ length: ROWS * COLS }, () => r() < 0.34); })();
      const winAt = (i) => ({ x: apt.x + 4 + (i % 3) * (WIN_W + 3), y: APT_TOP + 4 + Math.floor(i / 3) * (WIN_H + 4) });

      self.stage = { wheel, tank, coon, busy, winAt };

      env.on("step", (e) => sfx.play([{ freq: e.foot ? 190 : 160, dur: 0.035, type: "triangle", vol: e.who === "partner" ? 0.025 : 0.045 }]));
      env.on("land", (e) => pigeons.forEach((p) => { if (Math.abs(p.x + 4 - e.x) < 16) scare(p); }));

      function layout() {
        const { LW, SKY } = env, tight = LW < 200;
        wheel.x = Math.round(LW * (tight ? 0.13 : 0.14));
        apt.x = Math.round(LW * (tight ? 0.27 : 0.29));
        tank.x = Math.min(Math.round(LW * 0.68), env.table ? env.table.x - 23 : LW);
        const gap0 = apt.x + APT_W, gap1 = tank.x;
        tower.x = Math.round((gap0 + gap1) / 2) - (TOWER_W >> 1);
        tower.y = 27 - Math.round(Math.min(46, SKY * 0.3));
        whale.y = 24 - Math.round(SKY * 0.5);
        coon.x = tight ? wheel.x + 16 : gap0 + 7;
        wash = gap1 - gap0 > 34 ? { x0: gap0, x1: gap1 + 3 } : null;
        planters = [wheel.x - 14, gap0 + 26, LW - 30].filter((x) => x > 0 && !(tight && x > gap0));
        const spots = tight ? [gap0 - 14, gap0 - 4] : [apt.x - 24, apt.x - 13, gap1 - 11];
        pigeons = spots.map((x, i) => ({ x, home: x, y: CAP_Y - 7, ph: i * 1.9, fly: -1, dir: i % 2 ? -1 : 1 }));
        const r = seeded(5);
        stars = Array.from({ length: Math.round((LW * (SKY + 40)) / 300) }, () => ({ x: Math.floor(r() * LW), y: Math.floor(r() * (SKY + 40)) - SKY, big: r() < 0.18, ph: r() * 6 }));
      }

      function skyline(b, r, o) {
        for (let x = -3; x < env.LW;) {
          const w = o.w0 + Math.floor(r() * o.w1), top = o.y0 + Math.floor(r() * o.y1), kind = Math.floor(r() * 5), mid = (w - 1) / 2;
          const roof = (i) => { const d = Math.abs(i - mid); return kind === 0 ? Math.max(0, Math.round(d * 1.1) - 1) : kind === 1 ? (d > mid - 2 ? 5 : d > mid - 4 ? 2 : 0) : kind === 2 ? Math.round((d * d) / mid) : 0; };
          for (let i = 0; i < w; i++) for (let y = top + roof(i); y < env.GROUND; y++) dot(b, x + i, y, o.body);
          if (kind < 3) for (let k = 1; k < 6; k++) dot(b, x + Math.floor(mid), top - k, o.body);
          if (kind === 3) for (let i = 1; i < w - 1; i += 2) dot(b, x + i, top - 1, o.lit);
          for (let wy = top + 7; wy < 88; wy += 3) for (let wx = x + 2; wx < x + w - 1; wx += 2) if (r() < o.rate) dot(b, wx, wy, o.lit);
          x += w;
        }
      }

      function bake(b) {
        const { LW, LH, GROUND } = env, edges = [0, 21, 40, 56];
        for (let y = 0; y < GROUND; y++) for (let x = 0; x < LW; x++) {
          let i = edges.filter((e) => y >= e).length - 1;
          if (edges[i + 1] === y + 1 && (x + y) % 2 === 0) i++;
          dot(b, x, y, C("sky" + i));
        }
        skyline(b, seeded(12), { w0: 8, w1: 9, y0: 50, y1: 18, body: C("far"), lit: C("farLit"), rate: 0.16 });
        for (let y = tower.y - 4; y < GROUND; y++) for (let x = 0; x < TOWER_W; x++) {
          if (y < tower.y - 1 && (x < 4 || x > TOWER_W - 5)) continue;
          dot(b, tower.x + x, y, x === 0 || x === TOWER_W - 1 || y === tower.y - 4 || y === tower.y - 1 ? C("towerEdge") : C("tower"));
        }
        for (let y = tower.y + ROWS * 3 + 3; y < 88; y += 3) for (let c = 0; c < COLS; c++) dot(b, tower.x + 2 + c * 3, y, (c * 7 + y) % 4 ? C("off") : C("lit"));
        for (let k = 0; k < 9; k++) dot(b, tower.x + (TOWER_W >> 1), tower.y - 5 - k, C("towerEdge"));
        skyline(b, seeded(29), { w0: 11, w1: 10, y0: 68, y1: 10, body: C("mid"), lit: C("midLit"), rate: 0.3 });

        near.width = LW; near.height = LH;
        const n = near.getContext("2d");
        for (let x = 0; x < LW; x++) { dot(n, x, 82, C("track2")); dot(n, x, 83, C("track")); dot(n, x, 84, C("track")); if (x % 3 === 0) dot(n, x, 85, C("track")); if (x % 26 < 3) for (let y = 85; y < CAP_Y; y++) dot(n, x, y, C("track")); }
        for (let y = APT_TOP; y < CAP_Y; y++) for (let x = 0; x < APT_W; x++) {
          const edge = y < APT_TOP + 2, gap = (y - APT_TOP) % 3 === 2 || (x + (Math.floor((y - APT_TOP) / 3) % 2) * 3) % 6 === 0;
          dot(n, apt.x + x, y, x === 0 || x === APT_W - 1 ? "K" : edge ? C("aptEdge") : gap ? C("apt2") : C("apt"));
        }
        for (let x = -1; x <= APT_W; x++) dot(n, apt.x + x, APT_TOP - 1, "K");
        for (let i = 0; i < 6; i++) {
          const w = winAt(i);
          for (let y = -1; y <= WIN_H; y++) for (let x = -1; x <= WIN_W; x++) if (x < 0 || y < 0 || x === WIN_W || y === WIN_H) dot(n, w.x + x, w.y + y, y === WIN_H ? C("frame") : "K");
        }
        draw(n, TANK, tank.x, tank.y, { swaps: { a: C("tank0"), b: C("tank1"), c: C("tank2") } });
        for (let y = CAP_Y; y < GROUND; y++) for (let x = 0; x < LW; x++) {
          const row = Math.floor((y - 90) / 3), gap = (y - 90) % 3 === 2 || (x + (row % 2) * 4) % 8 === 0;
          dot(n, x, y, y < 90 ? C("cap") : y === 90 ? C("brick2") : gap ? C("brick2") : C("brick"));
        }
        const r = seeded(8);
        for (const px of planters) {
          for (let x = 0; x < 20; x++) {
            const h = 2 + Math.floor(r() * 4);
            for (let k = 0; k < h; k++) dot(n, px + x, CAP_Y - 1 - k, k > h - 2 ? C("leaf") : C("leaf2"));
            if (x % 3 === 1) { const c = M.flowers[(x / 3 | 0) % M.flowers.length], y = CAP_Y - 2 - h; dot(n, px + x, y, c); dot(n, px + x + 1, y, c); dot(n, px + x, y - 1, c); dot(n, px + x + 1, y - 1, "W"); }
          }
          for (let y = 0; y < 5; y++) for (let x = -1; x <= 20; x++) dot(n, px + x, CAP_Y + y, y === 4 || x === -1 || x === 20 ? "K" : y === 0 ? C("aptEdge") : C("apt"));
        }
        for (let y = GROUND; y < LH; y++) for (let x = 0; x < LW; x++) {
          const plank = Math.floor((y - GROUND) / 5), at = (x + plank * 37) % 74, seam = (y - GROUND) % 5 === 4 || at === 0;
          dot(n, x, y, y === GROUND ? C("deckEdge") : seam ? C("seam") : plank < 2 ? C("deck") : C("deck2"));
        }
        n.save(); n.fillStyle = env.P[C("pool")] || "#ffe9a8"; n.globalAlpha = 0.16;
        for (let cx = Math.round(LW / 8); cx < LW; cx += Math.round(LW / 4)) for (const [rx, ry] of [[24, 7], [15, 4]]) for (let y = -ry; y <= ry; y++) { const half = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 1))); n.fillRect(cx - half, GROUND + 10 + y, half * 2, 1); }
        n.restore();
      }

      function scare(p) { if (p.fly < 0) { p.fly = 0; tones([[420, 0, 0.05], [380, 0.06, 0.05], [440, 0.12, 0.05]], 0.05); } }

      function update(dt) {
        wheel.spin = Math.max(0, wheel.spin - dt); if (!wheel.held) wheel.a += dt * (wheel.spin > 0 ? 0.15 + Math.min(1, wheel.spin) * 1.9 : 0.15);
        whale.x += dt * 6; if (whale.x > env.LW + 30) whale.x = -46;
        if (whale.spout >= 0 && (whale.spout += dt) > 1.6) whale.spout = -1;
        train.t += dt; if (train.t > 17) train.t = 0;
        tank.wake = Math.max(0, tank.wake - dt);
        for (let i = 0; i < 6; i++) busy[i] = Math.max(0, busy[i] - dt);
        coon.t -= dt;
        if (coon.t <= 0) { coon.state = coon.state === "hide" ? "peek" : "hide"; coon.t = coon.state === "peek" ? 5 : 7; }
        coon.up += ((coon.state === "peek" ? 1 : 0) - coon.up) * Math.min(1, dt * 9);
        for (const p of pigeons) if (p.fly >= 0 && (p.fly += dt) > 6) p.fly = -1;
        if (state.t - (notes.last || 0) > (busy[1] > 0 ? 0.25 : 0.9)) { notes.last = state.t; const w = winAt(1); notes.push({ x: w.x + 9, y: w.y + 2, t: 0 }); }
        for (const n of notes) n.t += dt;
        const last = notes.last; notes = notes.filter((n) => n.t < 1.8); notes.last = last;
      }

      function drawWindows(ctx, t) {
        const pic = PICTURES[M.picture], n = litT < 0 ? 0 : REDUCED || env.film ? ROWS : Math.floor((t - litT) * 8);
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          const inPicture = pic[r - 1] && pic[r - 1][c] === "#";
          const color = r < n ? (inPicture ? M.pictureColor : C("off")) : windowLit[r * COLS + c] ? C("lit") : C("off");
          for (let k = 0; k < 4; k++) dot(ctx, tower.x + 1 + c * 3 + (k & 1), tower.y + 1 + r * 3 + (k >> 1), color);
        }
      }

      function drawWheel(ctx, t) {
        const { x, y, r } = wheel, chase = REDUCED ? 0 : Math.floor(env.beat(wheel.spin > 0 ? 14 : 5, 6, t));
        // in a film it turns by half a turn: the four colours of its cabins stand again where they stood
        const a = env.film ? wheel.a + env.beat(0.15, Math.PI, 0) : wheel.a;
        for (let d = 0; d < 34; d++) for (const s of [-1, 1]) if (y + d < CAP_Y) { dot(ctx, x + s * d * 0.45, y + d, "K"); dot(ctx, x + s * d * 0.45 + 1, y + d, C("frame")); }
        for (let k = 0; k < 8; k++) { const q = a + (k / 8) * Math.PI * 2; for (let d = 3; d < r; d++) dot(ctx, x + Math.cos(q) * d, y + Math.sin(q) * d, C("towerEdge")); }
        for (let i = 0; i < 126; i++) { const q = (i / 126) * Math.PI * 2; dot(ctx, x + Math.cos(q) * (r + 1), y + Math.sin(q) * (r + 1), "K"); dot(ctx, x + Math.cos(q) * r, y + Math.sin(q) * r, (i + chase) % 6 < 2 ? "W" : M.wheel[0]); }
        for (let k = 0; k < 8; k++) {
          const q = a + (k / 8) * Math.PI * 2, px = Math.round(x + Math.cos(q) * r), py = Math.round(y + Math.sin(q) * r), c = M.wheel[k % M.wheel.length];
          for (let i = -3; i <= 3; i++) for (let j = -1; j <= 5; j++) {
            if ((i === -3 || i === 3) && (j === -1 || j === 5)) continue;
            const rim = i === -3 || i === 3 || j === -1 || j === 5;
            dot(ctx, px + i, py + j, rim ? "K" : j === 1 || j === 2 ? (i === 0 ? c : C("room")) : c);
          }
        }
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) dot(ctx, x + i, y + j, Math.abs(i) + Math.abs(j) < 2 ? "W" : M.wheel[1]);
      }

      function drawTrain(ctx) {
        const CARS = 5, W = 24, lead = -W * CARS + train.t * 46;
        if (REDUCED || lead > env.LW) return;
        const riders = ["O", "g", "p", "D", "W", "Z"];
        for (let c = 0; c < CARS; c++) {
          const x0 = Math.round(lead + c * W);
          if (x0 > env.LW || x0 < -W) continue;
          for (let y = 0; y < 11; y++) for (let x = 0; x < W - 1; x++) {
            const rim = y === 0 || y === 10 || x === 0 || x === W - 2;
            const pane = y > 2 && y < 7 && x > 2 && x < W - 4 && (x - 3) % 6 < 4;
            dot(ctx, x0 + x, 71 + y, rim ? "K" : pane ? C("room") : y === 8 ? "W" : y > 8 ? M.train[1] : M.train[0]);
          }
          for (let k = 0; k < 3; k++) { const col = riders[(c * 3 + k) % 6], hx = x0 + 4 + k * 6; if ((c + k) % 4 === 3) continue; dot(ctx, hx, 74, col); dot(ctx, hx + 2, 74, col); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) dot(ctx, hx + i, 75 + j, col); dot(ctx, hx + 2, 75, "K"); }
        }
      }

      function drawNeighbors(ctx, t) {
        const clock = REDUCED ? 0 : t;
        for (let i = 0; i < 6; i++) {
          const w = winAt(i), hop = busy[i] > 0 && !env.film, f = Math.floor(env.beat(hop ? 7 : 1.6, 2, clock) + i * 0.6) % 2;
          const dark = i === 5, glow = dark ? (Math.floor(env.beat(3, 3, clock)) % 3 ? C("tv") : C("track2")) : i % 2 ? C("room2") : C("room");
          for (let y = 0; y < WIN_H; y++) for (let x = 0; x < WIN_W; x++) dot(ctx, w.x + x, w.y + y, glow);
          const y = w.y + 1;
          if (i === 0) draw(ctx, CAT[Math.floor(env.beat(hop ? 6 : 1.2, 2, clock)) % 2], w.x + 1, y);
          if (i === 1) draw(ctx, BEAR[f], w.x + 1, y);
          if (i === 2) draw(ctx, FOXES[f], w.x + 1, y);
          if (i === 3) {
            draw(ctx, FROG, w.x, y);
            const u = REDUCED ? 0.3 : env.beat(hop ? 1.6 : 0.8, 1, t) % 1, py = y + 5 - Math.sin(u * Math.PI) * (hop ? 16 : 5);
            for (let k = 0; k < 4; k++) { dot(ctx, w.x + 6 + k, py, "Y"); dot(ctx, w.x + 6 + k, py + 1, "O"); }
          }
          if (i === 4) draw(ctx, OWL[hop ? f : Math.floor(env.beat(0.5, 5, clock)) % 5 === 4 ? 1 : 0], w.x, y);
          if (i === 5) draw(ctx, MICE, w.x, y + (hop ? f : 0), { swaps: { s: Math.floor(env.beat(hop ? 9 : 2, 2, clock)) % 2 ? "C" : "S" } });
          if (met.has(i)) { const hx = w.x + WIN_W - 1, hy = w.y - 2; for (const [a, b] of [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) dot(ctx, hx + a, hy + b, "R"); }
        }
        for (const n of notes) { const x = n.x + n.t * 4 + Math.sin(env.beat(5, env.TAU, n.t)) * 2, y = n.y - n.t * 11; dot(ctx, x, y, "W"); dot(ctx, x + 1, y - 1, "W"); dot(ctx, x + 1, y - 2, "W"); dot(ctx, x + 1, y - 3, "W"); dot(ctx, x + 2, y - 3, "W"); dot(ctx, x + 1, y, "W"); }
      }

      function drawTankFace(ctx, t) {
        const x = tank.x, y = tank.y + 8, awake = tank.wake > 0, blink = !REDUCED && env.beat(1, 3.4, t) % 3.4 < 0.14;
        for (const ex of [6, 13]) {
          if (awake && !blink) { for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) dot(ctx, x + ex + i, y + j, "K"); dot(ctx, x + ex, y, "W"); }
          else { dot(ctx, x + ex - 1, y + 1, "K"); dot(ctx, x + ex, y + 2, "K"); dot(ctx, x + ex + 1, y + 2, "K"); dot(ctx, x + ex + 2, y + 1, "K"); }
        }
        for (const bx of [4, 5, 15, 16]) dot(ctx, x + bx, y + 4, "p");
        if (awake) { for (let i = 0; i < 3; i++) { dot(ctx, x + 9 + i, y + 4, "K"); dot(ctx, x + 9 + i, y + 5, i === 1 ? "R" : "K"); } }
        else { dot(ctx, x + 9, y + 4, "K"); dot(ctx, x + 10, y + 5, "K"); dot(ctx, x + 11, y + 4, "K"); }
        if (!awake && !REDUCED) { const u = env.beat(0.45, 1, t) % 1; HB.font.text(ctx, "Z", Math.round(x + 20 + u * 4), Math.round(y - 6 - u * 9), { color: "W" }); }
      }

      function drawBack(ctx, t) {
        for (const s of stars) {
          if (s.x > tower.x - 2 && s.x < tower.x + TOWER_W + 2 && s.y > tower.y - 15) continue;
          const on = REDUCED || Math.floor(env.beat(0.8, 5, t) + s.ph) % 5 !== 0;
          dot(ctx, s.x, s.y, on ? C("star") : C("starDim"));
          if (s.big && on) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(ctx, s.x + i, s.y + j, C("starDim"));
        }
        const wx = REDUCED ? Math.round(env.LW * 0.72) : whale.x, wy = whale.y + (REDUCED ? 0 : Math.round(Math.sin(env.beat(0.9, env.TAU, t)) * 2));
        drawWindows(ctx, t);
        if (REDUCED || Math.floor(env.beat(1, 2, t)) % 2) { dot(ctx, tower.x + (TOWER_W >> 1), tower.y - 14, "R"); dot(ctx, tower.x + (TOWER_W >> 1), tower.y - 13, "R"); }
        draw(ctx, WHALE, wx, wy, M.whale ? { swaps: M.whale } : undefined);
        if (whale.spout >= 0) for (let k = 0; k < 9; k++) { const u = (whale.spout * 1.3 + k / 9) % 1, s = (k % 3) - 1; dot(ctx, wx + 17 + s * u * 8, wy - Math.sin(u * Math.PI) * 9, k % 2 ? "C" : "W"); dot(ctx, wx + 18 + s * u * 8, wy - Math.sin(u * Math.PI) * 9, "S"); }
        drawWheel(ctx, t);
        drawTrain(ctx);
        ctx.drawImage(near, 0, 0);
        if (coon.up > 0.08) { const show = Math.round(coon.up * RACCOON.length); draw(ctx, RACCOON.slice(0, show), coon.x, CAP_Y - show); }
        if (coon.up > 0.6) draw(ctx, PIZZA, coon.x + 8, CAP_Y - 5 + (REDUCED ? 0 : Math.floor(env.beat(5, 2, t)) % 2));
        drawNeighbors(ctx, t);
        drawTankFace(ctx, t);

        const w = M.sign.length * 4 + 3, sx = apt.x + ((APT_W - w) >> 1), sy = APT_TOP - 13, on = REDUCED || Math.floor(env.beat(5, 23, t)) % 23 !== 0;
        for (const px of [sx + 3, sx + w - 4]) for (let y = sy + 9; y < APT_TOP - 1; y++) dot(ctx, px, y, "K");
        for (let y = 0; y < 9; y++) for (let x = 0; x < w; x++) dot(ctx, sx + x, sy + y, y === 0 || y === 8 || x === 0 || x === w - 1 ? (on ? M.signColor : C("off")) : "K");
        HB.font.text(ctx, M.sign, sx + 2, sy + 2, { color: on ? "W" : C("off") });

        if (wash) {
          const items = ["towel", "boxers", "sock", "shirt"], span = wash.x1 - wash.x0, lineY = (x) => 62 + Math.round(4 * (1 - (((x - wash.x0) / span) * 2 - 1) ** 2));
          for (let x = wash.x0; x < wash.x1; x++) dot(ctx, x, lineY(x), "W");
          items.forEach((name, i) => {
            const g = GARMENTS[name], x = Math.round(wash.x0 + 5 + (i * (span - 8)) / items.length), y = lineY(x + 3) + 1;
            g.forEach((row, r) => { const lean = REDUCED ? 0 : Math.round(Math.sin(env.beat(1.7, env.TAU, t) + i + r * 0.25) * (r / 4)); [...row].forEach((ch, c) => { if (ch !== ".") dot(ctx, x + c + lean, y + r, ch === "W" ? "W" : M.wash["abcd".indexOf(ch)]); }); });
          });
        }
        for (const p of pigeons) {
          if (p.fly >= 0) {
            const u = p.fly < 1.6 ? p.fly / 1.6 : p.fly > 4.4 ? (6 - p.fly) / 1.6 : 1;
            if (u < 1) draw(ctx, PIGEON_FLY[Math.floor(env.beat(12, 2, t)) % 2], p.x + p.dir * u * 70, p.y - u * 100);
          } else draw(ctx, PIGEON[REDUCED ? 0 : Math.floor(env.beat(1.7, 4, t) + p.ph) % 4 === 0 ? 1 : 0], p.x, p.y);
        }
      }

      function drawMid(ctx, t) {
        const rate = state.partyT > 0 ? 4 : 1.2;
        for (let x = 0; x < env.LW; x++) dot(ctx, x, wireY(x), "K");
        for (let x = 5, i = 0; x < env.LW - 3; x += 9, i++) {
          const y = wireY(x), on = REDUCED || Math.floor(env.beat(rate, 4, t) + i * 0.7) % 4 !== 0, c = on ? M.bulbs[i % M.bulbs.length] : C("off");
          if (on) { ctx.save(); ctx.globalAlpha = 0.24; for (let k = -2; k <= 3; k++) for (let j = -1; j <= 4; j++) if (Math.abs(k - 0.5) + Math.abs(j - 1.5) < 3.5) dot(ctx, x + k, y + 1 + j, c); ctx.restore(); }
          dot(ctx, x, y + 1, "K"); dot(ctx, x + 1, y + 1, "K");
          dot(ctx, x, y + 2, on ? "W" : c); dot(ctx, x + 1, y + 2, c); dot(ctx, x, y + 3, c); dot(ctx, x + 1, y + 3, c);
        }
      }

      const HELLO = [
        ["MEOW!", [[700, 0], [900, 0.1, 0.2]]],
        ["JAZZ TIME!", [[392, 0], [466, 0.12], [523, 0.24], [587, 0.36], [523, 0.48, 0.25]]],
        ["CHA CHA CHA!", [[523, 0], [659, 0.15], [784, 0.3], [784, 0.42], [784, 0.54]]],
        ["FLIP!", [[330, 0], [660, 0.08, 0.2]]],
        ["HOO'S THERE?", [[330, 0, 0.2], [294, 0.24, 0.3]]],
        ["SHH, MOVIE!", [[880, 0, 0.05], [988, 0.07, 0.05]]],
      ];
      function click(x, y) {
        for (let i = 0; i < 6; i++) {
          const w = winAt(i);
          if (!inBox(x, y, w.x - 1, w.y - 1, WIN_W + 2, WIN_H + 3)) continue;
          busy[i] = 3; met.add(i);
          floatText(HELLO[i][0], w.x + 5, w.y - 5, "W"); tones(HELLO[i][1], 0.08, i === 1 ? "sawtooth" : "triangle");
          if (i === 2) hearts(w.x + 5, w.y, 3);
          if (met.size === 6 && litT < 0) {
            litT = state.t; wheel.spin = 5; sfx.twinkle(); busy.fill(5);
            floatText("HELLO, NEIGHBORS!", env.LW / 2, tower.y - 6, "Y");
            burst(tower.x + (TOWER_W >> 1), tower.y + 14, 30, { colors: ["W", "p", "Y", "S"] });
          }
          return true;
        }
        const p = pigeons.find((q) => q.fly < 0 && inBox(x, y, q.x - 1, q.y - 2, 10, 9));
        if (p) { pigeons.forEach(scare); floatText("COO!", p.x + 4, p.y - 4, "W"); return true; }
        if (coon.up > 0.5 && inBox(x, y, coon.x - 1, CAP_Y - 11, 17, 12)) { coon.state = "hide"; coon.t = 7; floatText("MY PIZZA!", coon.x + 6, CAP_Y - 14, "Y"); tones([[300, 0, 0.06], [240, 0.08, 0.1]], 0.08, "square"); env.ground.drop({ sprite: PIZZA, x: coon.x + 6, y: CAP_Y, vx: 14, vy: -40 }); return true; }
        if (inBox(x, y, tank.x, tank.y, 21, 19)) {
          tank.wake = 4; tank.taps++;
          floatText(["HUH?", "OH, HI!", "HEE HEE!"][(tank.taps - 1) % 3], tank.x + 10, tank.y - 4, "W"); tones([[196, 0, 0.12], [262, 0.12, 0.16]], 0.08);
          if (tank.taps % 3 === 0) { burst(tank.x + 10, tank.y + 2, 24, { colors: ["S", "C", "W"], min: 12, max: 40, up: 34 }); sfx.fizz(); }
          return true;
        }
        if (!REDUCED && inBox(x, y, whale.x, whale.y - 2, 30, 17)) { whale.spout = 0; floatText("WOOOO!", whale.x + 16, whale.y - 9, "C"); tones([[220, 0, 0.35], [330, 0.25, 0.4]], 0.08, "sine"); return true; }
        // the wheel's circle reaches over the top of the christmas tree, and the tree wins there
        const xt = HB.christmasTree, tr = xt && xt.tree();
        if (Math.hypot(x - wheel.x, y - wheel.y) < 13 && !(tr && inBox(x, y, tr.x - 1, tr.y + 3, xt.TREE_W + 2, xt.TREE_H - 3))) { wheel.spin = 4; floatText("WHEEE!", wheel.x, wheel.y - 24, "Y"); tones([[523, 0], [587, 0.08], [659, 0.16], [784, 0.24], [1047, 0.32, 0.2]]); return true; }
        return false;
      }

      /* In a film (see party.js, section 9): the wheel turns by half a turn, the lights, the windows' animals and the tank's
         breath go round, the notes rise from the second window in a steady stream, and the train, if the loop is long enough
         to hold the whole of it, crosses once. The whale drifts too slowly to come round and stays where it is. */
      let kept = null;
      function film(on) {
        if (!on) { if (kept) { train.t = kept.train; notes = kept.notes; } kept = null; return; }
        if (!kept) kept = { train: train.t, notes };
        const f = env.film, w = winAt(1), every = 0.9, rounds = Math.max(1, Math.round(f.span / every)), u = ((f.phase * rounds) % 1) * every;
        notes = [{ x: w.x + 9, y: w.y + 2, t: u }, { x: w.x + 9, y: w.y + 2, t: u + every }];
        notes.last = kept.notes.last;
        const need = (env.LW + 24 * 5) / 46 + 0.6; // how long the train takes to cross
        train.t = f.span >= need ? Math.min(f.phase * f.span, 16.9) : 0;
      }

      // the wall and the deck, without the flat, the tank and the toys that stand on them
      const drawStill = (ctx) => ctx.drawImage(near, 0, CAP_Y, env.LW, env.LH - CAP_Y, 0, CAP_Y, env.LW, env.LH - CAP_Y);

      return { layout, bake, update, drawStill, drawBack, drawMid, drawFront() {}, click, film };
    },
  };
})(window.HB);
