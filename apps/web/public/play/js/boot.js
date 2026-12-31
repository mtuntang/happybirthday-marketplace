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
  const AFTER_PACKS = HB.bundled ? ["after-packs"] : ["packs", "audio", "lock", "print", "ui", "party"];
  function scripts(spec) {
    const packs = Object.entries(PACK_DIRS).map(([kind, dir]) => `packs/${dir}/${spec[kind]}`);
    const moment = `packs/moments/${spec.occasion}-${spec.scenery}-${spec.character}`;
    return [...BEFORE_PACKS, ...packs, moment, ...AFTER_PACKS];
  }

  function start(spec) {
    HB.spec = spec;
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
