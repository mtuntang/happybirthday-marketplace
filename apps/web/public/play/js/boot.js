/* ==========================================================================
   BOOT — resolves the CardSpec, then loads the engine.
   The engine scripts read HB.spec at load time and trust it: validation lives
   in @hbm/spec, at the server and builder boundary, not here.
   Spec sources, first match wins:
     1. window.CARD_SPEC             (the server injects it into a paid card)
     2. ?spec=<url>                  (tests and dev)
     3. postMessage from the parent  (the builder preview, when ?preview is set)
     4. fixtures/demo.json           (no spec given)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  // Same order the page used to list them; each file needs the ones before it.
  const ENGINE = ["sprites", "font", "audio", "lock", "ui", "party"];

  function start(spec) {
    HB.spec = spec;
    // async = false keeps dynamically added scripts executing in order
    for (const name of ENGINE) {
      const s = document.createElement("script");
      s.src = `js/${name}.js`;
      s.async = false;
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
    loadJson(params.get("spec")).then(start, fail);
  } else if (params.has("preview") && window.parent !== window) {
    window.addEventListener("message", function onSpec(e) {
      if (e.source !== window.parent || e.origin !== location.origin) return;
      if (!e.data || e.data.type !== "hb:spec") return;
      window.removeEventListener("message", onSpec);
      start(e.data.spec);
    });
    // the engine has no teardown, so the parent reloads the iframe per spec
    window.parent.postMessage({ type: "hb:ready" }, location.origin);
  } else {
    loadJson("fixtures/demo.json").then(start, fail);
  }
})(window.HB);
