/* ==========================================================================
   BOOT — resolves the CardSpec, then loads the engine.
   The engine scripts read HB.spec at load time and trust it: validation lives
   in @hbm/spec, at the server and builder boundary, not here.
   Spec sources, first match wins:
     1. window.CARD_SPEC             (the server injects it into a paid card)
     2. ?spec=fixtures/<name>.json   (tests and dev; nothing else, or a link could carry an unpaid card)
     3. postMessage from the parent  (the builder preview, when ?preview is set)
     4. fixtures/demo.json           (no spec given)
   The spec names three packs (character, occasion, scenery). Each lives in
   js/packs/<kind>/<id>.js and registers itself in HB.packs; packs.js then
   resolves the three into HB.pack for the engine.
   A fourth file is optional: the combo's own moment, js/packs/moments/
   <occasion>-<scenery>-<character>.js, registered as HB.packs.moments["<o>/<s>/<c>"].
   Most combos have none, so a missing file is ignored (its 404 is not an error).
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // spec field -> folder under js/packs/ (and key in HB.packs)
  const PACK_DIRS = { character: "characters", occasion: "occasions", scenery: "sceneries" };
  HB.packs = { characters: {}, occasions: {}, sceneries: {}, moments: {} };

  // Each file needs the ones before it. Only the three packs the spec names load, plus the combo's moment if it has one.
  const OPTIONAL = (name) => name.startsWith("packs/moments/");
  const BEFORE_PACKS = HB.bundled ? ["before-packs"] : ["sprites", "font"];
  const AFTER_PACKS = HB.bundled ? ["after-packs"] : ["packs", "audio", "lock", "print", "same", "ui", "party"];
  function scripts(spec) {
    const packs = Object.entries(PACK_DIRS).map(([kind, dir]) => `packs/${dir}/${spec[kind]}`);
    const moment = `packs/moments/${spec.occasion}-${spec.scenery}-${spec.character}`;
    return [...BEFORE_PACKS, ...packs, moment, ...AFTER_PACKS];
  }

  /* The emoji sheet (emoji/sheet.png with its index, js/emoji-index.js) loads only for a card whose own text holds an
     emoji: the name, the pet's first words or the sender. It must be there before font.js runs, because the font reads
     it then. The test is loose on purpose: font.js decides which emoji the sheet has. A character that has a text style
     and an emoji style counts only with U+FE0F, so a name with "♥" in it loads nothing. */
  const hasEmoji = (spec) =>
    [spec.recipient && spec.recipient.name, spec.message && spec.message.line, spec.message && spec.message.from]
      .some((text) => typeof text === "string" && /\p{Emoji_Presentation}|\p{Extended_Pictographic}[\uFE0F\u200D]|\u20E3/u.test(text));
  const loadEmoji = () =>
    new Promise((resolve) => {
      const index = document.createElement("script"), sheet = new Image();
      let waiting = 2, failed = false;
      const done = (ok) => {
        failed = failed || !ok;
        if (--waiting) return;
        if (failed) delete HB.emojiIndex; // no sheet: font.js draws no emoji, and a name with one is dropped as it always was
        else HB.emojiSheet = sheet;
        resolve();
      };
      sheet.crossOrigin = "anonymous"; // a picture from another origin would stop the canvas from being saved; this one then fails to load
      sheet.onload = () => done(true);
      sheet.onerror = () => done(false);
      sheet.src = "emoji/sheet.png";
      index.src = "js/emoji-index.js";
      index.onload = () => done(true);
      index.onerror = () => done(false);
      document.body.appendChild(index);
    });

  function start(spec) {
    HB.spec = spec;
    if (hasEmoji(spec)) loadEmoji().then(() => run(spec));
    else run(spec);
  }

  function run(spec) {
    // async = false keeps dynamically added scripts executing in order
    for (const name of scripts(spec)) {
      const s = document.createElement("script");
      s.src = `js/${name}.js`;
      s.async = false;
      if (OPTIONAL(name)) s.onerror = () => s.remove(); // a combo without a moment: carry on
      document.body.appendChild(s);
    }
  }

  const loadJson = (url) =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.json();
    });
  const fail = (err) => console.error("could not load the card spec:", err);

  const params = new URLSearchParams(location.search);
  if (window.CARD_SPEC) {
    start(window.CARD_SPEC);
  } else if (params.has("spec")) {
    const spec = params.get("spec");
    if (/^fixtures\/[\w-]+\.json$/.test(spec)) loadJson(`/play/${spec}`).then(start, fail);
    else fail(new Error("?spec= only takes fixtures/<name>.json"));
  } else if (params.has("preview") && window.parent !== window) {
    window.addEventListener("message", function onSpec(e) {
      if (e.source !== window.parent || e.origin !== location.origin) return;
      if (!e.data || e.data.type !== "hb:spec") return;
      window.removeEventListener("message", onSpec);
      HB.preview = true; // only this branch: a served card (CARD_SPEC) or a fixture never gets the preview-only ui calls
      start(e.data.spec);
    });
    // the engine has no teardown, so the parent reloads the iframe per spec
    window.parent.postMessage({ type: "hb:ready" }, location.origin);
  } else {
    loadJson("/play/fixtures/demo.json").then((spec) => { HB.demo = true; start(spec); }, fail); // the page opened with no card: the sample
  }
})(window.HB);
