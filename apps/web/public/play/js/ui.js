/* ==========================================================================
   PAGE UI — everything outside the canvas
   spec -> params, title screen, toolbar buttons,
   dialogs, the reward, rotating hints. The words come from the occasion pack
   (HB.pack.occasion.copy). Loaded BEFORE party.js, which calls back into HB.ui.
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------------- the card: HB.spec -> the params party.js reads ---- */
  const spec = HB.spec;
  const params = {
    name: spec.recipient.name,
    age: spec.recipient.age,
    msg: spec.message.body,
    from: spec.message.from,
    line: spec.message.line || "", // fixtures and injected specs can lack it
  };
  HB.params = params;

  const { character, occasion, scenery } = HB.pack, copy = occasion.copy;
  // the page around the card takes the occasion's colours: { bg, check } as CSS colours (style.css)
  if (occasion.page) {
    document.body.style.setProperty("--page-bg", occasion.page.bg);
    document.body.style.setProperty("--page-check", occasion.page.check);
  }
  // the page's static text is neutral; the occasion pack words it
  $("start-title").replaceChildren(...copy.startTitle.flatMap((line, i) => (i ? [document.createElement("br"), line] : [line])));
  $("stage").setAttribute("aria-label", copy.stageLabel(character, scenery));
  $("btn-jet").textContent = copy.flyerButton;
  document.querySelector(".goal-intro").innerHTML = copy.goalsIntro;
  const title = copy.title(params.name);
  /* A title goes on the page in two parts, the greeting and the name. A narrow screen breaks between them first, and a last word
     with no letter in it (a heart, an emoji, the "!") stays with the word before it, so nothing is left alone on a line. */
  const keepEnd = (text) => text.replace(/ (?=[^\s\p{L}\p{N}]+$)/u, " ");
  function setTitle(el, text) {
    const cut = text.indexOf(", ") + 1;
    const parts = cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
    el.style.setProperty("--longest", Math.max(...parts.map((part) => [...part].length))); // style.css sizes the title so that each part fits one line
    el.replaceChildren(...parts.flatMap((part, i) => {
      const span = document.createElement("span");
      span.className = "title-part";
      span.textContent = keepEnd(part);
      return i ? [" ", span] : [span];
    }));
  }
  setTitle($("greeting"), title);
  document.title = title;
  $("subtitle").textContent = copy.subtitle(params.age);
  $("start-name").textContent = params.name ? `for ${params.name}` : "a pixel party";

  /* ---------------- sound button */
  const soundBtn = $("btn-sound");
  function setSoundBtn() {
    const m = HB.audio.isMuted();
    soundBtn.textContent = m ? "Sound: off" : "Sound: on";
    soundBtn.setAttribute("aria-pressed", String(!m));
  }
  soundBtn.addEventListener("click", () => {
    HB.audio.setMuted(!HB.audio.isMuted());
    setSoundBtn();
  });
  setSoundBtn();

  /* Entering the game. Normally this happens when the lock screen finishes
     fading out (js/lock.js fires "hb:unlocked"); the Press Start title screen
     is only a fallback if there's no lock. Order, once the transition is
     FULLY done: the pet says the sender's line -> 3 s later the goals popup opens. */
  const start = $("start");
  const TITLE_FADE_MS = 400; // matches .start transition in style.css
  let started = false;
  const locked = () => HB.lock && HB.lock.isLocked();
  // `again`: this browser already won this card, and came for its reward (the title screen's second button).
  function begin(fadeMs = TITLE_FADE_MS, again = false) {
    // never start while the lock screen is still in the page (it fires
    // "hb:unlocked" only after it has fully faded out and removed itself)
    if (started || locked() || document.getElementById("lock")) return;
    started = true;
    if (!again) window.dispatchEvent(new Event("hb:started")); // opening the reward again is not opening the card
    HB.audio.ensure();
    if (fadeMs) {
      start.classList.add("is-hidden");
      setTimeout(() => { start.hidden = true; }, fadeMs);
    } else start.hidden = true;
    $("stage").focus({ preventScroll: true });
    setTimeout(() => {
      if (again) { markUnlocked(); openCollage(); return; }
      // the sender's own words: the pet says them as the party starts and keeps them up until the popup opens
      game().opening.show();
      if (params.line) announce(params.line);
      // explain the goals + reward. The welcome flyby waits until that
      // popup is closed so it isn't hidden behind it.
      setTimeout(() => {
        game().opening.end();
        updateGoals(game().GOALS, game().goals());
        openDialog($("goals"));
        // once it is closed the pet says them again, for a few seconds
        $("goals").addEventListener("close", () => { game().scheduleFlyby(1.5); game().opening.show(3); }, { once: true });
      }, 3000);
    }, fadeMs);
  }
  // A card this browser has won (HB.finishedBefore, set by the card page; never in a preview, a fixture or a first visit)
  // keeps its title screen, and offers the reward beside Press start. After a password it comes back for the same reason.
  const finishedBefore = HB.finishedBefore === true && !HB.preview;
  $("btn-reopen").hidden = !finishedBefore;
  window.addEventListener("hb:unlocked", () => {
    if (!finishedBefore) return begin(0);
    start.hidden = false;
    $("btn-start").focus();
  });
  $("btn-start").addEventListener("click", () => begin());
  $("btn-reopen").addEventListener("click", () => begin(TITLE_FADE_MS, true));
  window.addEventListener("keydown", (e) => {
    if (started || start.hidden || (e.target.closest && e.target.closest("input, textarea, #lock, #btn-reopen"))) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); begin(); }
  });
  // ?attract (the landing page's level window): skip the title screen and show the scene itself, silent until a
  // visitor presses something. Nothing else changes, so the toolbar still works.
  const attract = new URLSearchParams(location.search).has("attract") && !locked();
  if (attract) start.hidden = true;
  else if (!locked()) $("btn-start").focus();
  // the world waits for this (the partner walks in, the idle clock starts): the title screen is gone or was never there
  const hasBegun = () => started || attract;

  /* ---------------- toolbar ----------------------------------------- */
  const game = () => HB.game;
  $("btn-blow").addEventListener("click", () => game().blowAll());
  $("btn-relight").addEventListener("click", () => game().relight());
  $("btn-fw").addEventListener("click", () => game().fireworks());
  $("btn-snap").addEventListener("click", () => game().snapshot());
  $("btn-jet").addEventListener("click", () => game().flyby());

  // Relock: the lock isn't saved anywhere, so reloading brings it back.
  const relockBtn = $("btn-relock");
  relockBtn.hidden = !HB.lock;
  relockBtn.addEventListener("click", () => {
    HB.audio.sfx.clank();
    relockBtn.disabled = true;
    relockBtn.textContent = "Locking...";
    document.body.classList.add("relocking");
    setTimeout(() => location.reload(), 450);
  });

  /* ---------------- dialogs ----------------------------------------- */
  /* One modal at a time: if another is already open (e.g. the wish card and
     the reward collage both fire after the last candle), queue it. */
  const queue = [];
  function openDialog(d) {
    if (d.open || queue.includes(d)) return;
    if (document.querySelector("dialog[open]")) { queue.push(d); return; }
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
  }
  document.querySelectorAll("dialog").forEach((d) =>
    d.addEventListener("close", () => {
      const next = queue.shift();
      if (next) setTimeout(() => openDialog(next), 250);
    }));
  document.querySelectorAll("[data-close]").forEach((b) =>
    b.addEventListener("click", () => {
      const d = b.closest("dialog");
      if (d.close) d.close(); else { d.removeAttribute("open"); d.dispatchEvent(new Event("close")); }
    }));

  // wish card, opened after the candles go out
  function openCard() {
    setTitle($("card-title"), title);
    $("card-msg").textContent = params.msg || copy.cardMessage(character);
    $("card-from").textContent = params.from ? `with love, ${params.from}` : copy.cardFrom(character);
    openDialog($("card"));
  }

  // goals
  const goalsBtn = $("btn-goals");
  /* A player who cannot finish a game has a way to the gift: after 10 minutes of play (the game's own clock, so a card left in a hidden tab
     does not count) the goals list offers it. Not in a preview or the demo, which have no gift to earn, and not before the lock screen is open. */
  const SKIP_AFTER_S = 10 * 60;
  const skipBtn = $("btn-skip");
  const canSkip = () => !HB.preview && !HB.demo && !attract && !locked() && !rewardOpen && game().played() >= SKIP_AFTER_S;
  const showSkip = () => { skipBtn.hidden = !canSkip(); };
  setInterval(() => { if ($("goals").open) showSkip(); }, 1000); // the list may be open when the time comes
  skipBtn.addEventListener("click", () => { $("goals").close(); unlockReward(); });
  function updateGoals(list, done) {
    goalsBtn.textContent = `★ ${done.size}/${list.length}`;
    $("reward-status").textContent = rewardOpen
      ? "Reward: unlocked!"
      : `Reward: locked (${done.size}/${list.length})`;
    $("reward-row").classList.toggle("unlocked", rewardOpen);
    $("btn-open-reward").hidden = !rewardOpen;
    showSkip();
    const ul = $("goal-list");
    ul.textContent = "";
    for (const g of list) {
      const li = document.createElement("li");
      const got = done.has(g.id);
      li.className = got ? "done" : "";
      const text = document.createElement("span");
      text.textContent = `${got ? "★" : "☆"} ${g.secret && !got ? "???" : g.name} — ${g.desc}`; // the dash never starts a line
      li.append(text);
      const step = got ? null : game().progress(g.id); // [done, of] for a goal with a count, in a column of its own on the right
      if (step) {
        const count = document.createElement("span");
        count.className = "goal-count";
        count.textContent = `${step[0]}/${step[1]}`;
        li.append(count);
      }
      ul.appendChild(li);
    }
  }
  goalsBtn.addEventListener("click", () => {
    updateGoals(game().GOALS, game().goals());
    openDialog($("goals"));
  });

  /* ---------------- final reward: a collage or a letter, in a pixel photo frame ---- */
  // spec.reward is a union: { kind: "collage", items } or { kind: "letter", paragraphs, sign }.
  const reward = spec.reward;
  let rewardOpen = false, rewardBuilt = false;
  const rewardBtn = $("btn-reward");

  // "wide" items span 2 columns; GIFs get a little badge. A clip (by its extension, like the GIF) plays muted on a loop
  // inside its polaroid; with reduced motion it waits for the player's own controls instead.
  const OWN_ASSET = /^\/assets\/cards\//;
  const PER_PRINT = 4;
  /** Up to four photos sit side by side; more share four frames and take turns (print.js, `timetable`). */
  function layFrames(figures) {
    const many = figures.length > PER_PRINT;
    const frames = Array.from({ length: many ? PER_PRINT : 0 }, () => Object.assign(document.createElement("div"), { className: "print-stack" }));
    figures.forEach((fig, i) => {
      fig.toggleAttribute("data-away", i >= PER_PRINT);
      if (many) frames[i % PER_PRINT].appendChild(fig);
    });
    $("collage-grid").replaceChildren(...(many ? frames : figures));
  }
  /* The print never shows one picture twice, though a buyer can add it twice (same.js). A photo stays blank until it has been compared
     with the ones before it, and a copy leaves the print before it was ever seen. Saving waits for this. */
  let checked = Promise.resolve();
  function leaveCopiesOut(figures) {
    const media = (fig) => fig.querySelector("img, video");
    for (const fig of figures) {
      const el = media(fig);
      fig.classList.add("is-waiting");
      el.addEventListener("error", () => { el.removeAttribute("crossorigin"); el.src = el.getAttribute("src"); }, { once: true }); // the bucket said no: show it, unchecked
    }
    let left = figures;
    checked = HB.findCopies(figures.map(media), (el) => el.closest(".polaroid").classList.remove("is-waiting"), (el) => {
      left = left.filter((fig) => media(fig) !== el);
      layFrames(left);
      if (print && $("collage").open) print.start(print.at());
    });
  }
  function buildCollage() {
    const grid = $("collage-grid");
    grid.hidden = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const many = reward.items.length > 1;
    const figures = reward.items.map((item) => {
      const clip = /\.(mp4|webm|mov)$/.test(item.src);
      const fig = document.createElement("figure");
      fig.className = "polaroid print-item" + (item.wide ? " wide" : "") + (/\.gif$/.test(item.src) ? " is-gif" : "") + (clip ? " is-clip" : "");
      if (clip) {
        const video = document.createElement("video");
        if (many) video.crossOrigin = "anonymous"; // a stored photo or clip is behind a redirect to the bucket, and only this way may a canvas read it
        video.src = item.src;
        video.setAttribute("aria-label", item.alt);
        video.muted = true;
        video.playsInline = true;
        video.preload = "metadata";
        fig.appendChild(video);
        if (reduced) { video.controls = true; video.loop = true; } else fig.appendChild(Object.assign(document.createElement("canvas"), { className: "clip-last", hidden: true })); // print.js plays it
      } else {
        const img = document.createElement("img");
        if (many) img.crossOrigin = "anonymous";
        img.src = item.src;
        img.alt = item.alt;
        img.decoding = "async";
        fig.appendChild(img);
      }
      return fig;
    });
    layFrames(figures);
    if (many) leaveCopiesOut(figures);
    if (reward.items[0] && OWN_ASSET.test(reward.items[0].src)) $("collage-keep").hidden = false;
  }
  // One paragraph per string; `from` (when given) replaces the sign-off.
  function buildLetter() {
    const box = $("reward-letter");
    box.hidden = false;
    reward.paragraphs.forEach((text, i) => {
      const p = document.createElement("p");
      p.textContent = text;
      p.style.setProperty("--delay", `${i * 180}ms`);
      box.appendChild(p);
    });
    const sign = document.createElement("p");
    sign.className = "letter-sign";
    sign.textContent = params.from ? `with love, ${params.from}` : reward.sign;
    sign.style.setProperty("--delay", `${reward.paragraphs.length * 180}ms`);
    box.appendChild(sign);
  }
  function openCollage() {
    if (!rewardBuilt) {
      rewardBuilt = true;
      if (reward.kind === "collage") buildCollage(); else buildLetter();
    }
    $("collage-title").textContent = copy.collageTitle(params.name);
    openDialog($("collage"));
  }

  // The recipient's way to send a card of their own, starting from the same occasion. In a preview it would load the site inside its own frame.
  $("make-one").href = `/design?occasion=${encodeURIComponent(HB.pack.occasion.id)}&via=card`;
  $("make-one").hidden = !!HB.preview;

  // The print is drawn while its dialog is open: the dialog may wait its turn in the queue, so watch `open` itself.
  let print = null, canVideo = null, nextAt = null, nextShape = "portrait"; // the reward opens tall, on every screen; a preview may ask for the other
  const videoBtn = $("print-video"), printStatus = $("print-status");
  const made = {}; // the finished file of each shape (tall, wide), kept until the reward closes
  new MutationObserver(() => {
    if (!$("collage").open) { if (print) print.stop(); game().pause(false); game().pose(false); game().shape(null); for (const k in made) delete made[k]; return; }
    print ??= HB.createPrint({
      root: $("print"), stage: $("stage"), name: params.name, from: params.from,
      title: copy.collageTitle(params.name).replace(/ ♥$/, params.name ? " ♥" : "!"), lines: copy.startTitle,
    });
    // The button waits for the answer to "can this browser write video?". One that cannot saves a GIF.
    HB.canMakeVideo().then((ok) => { canVideo = ok; markVideo(); });
    printStatus.hidden = true;
    game().pose(true);
    game().pause(true);
    game().shape(nextShape);
    nextShape = "portrait";
    print.start(nextAt);
    nextAt = null;
    markShape();
  }).observe($("collage"), { attributes: true, attributeFilter: ["open"] });
  window.addEventListener("resize", () => { if (print && $("collage").open) print.layout(); });
  /* Tall or wide, whatever the screen: the party is drawn in that shape, the print follows, and the video is that print. */
  const shapeBtns = [...document.querySelectorAll("[data-shape]")];
  const shapeNow = () => ($("stage").width < 200 ? "portrait" : "landscape");
  const shapeKey = () => (shapeNow() === "portrait" ? "tall" : "wide");
  function markShape() {
    for (const b of shapeBtns) b.setAttribute("aria-pressed", String(b.dataset.shape === shapeNow()));
    markVideo();
  }
  function setShape(name) {
    if (name !== shapeNow()) { printStatus.hidden = true; game().shape(name); print.layout(); } // what it said was about the other shape
    markShape();
  }
  for (const b of shapeBtns) b.addEventListener("click", () => { $("print").classList.add("is-still"); setShape(b.dataset.shape); });

  /* ONE button saves the reward, as an MP4 in the shape on show. It says Save, and Making 40% while it works. */
  // On an iPhone or iPad a download goes to Files, and only the phone's own menu can put a video in Photos. So there the button asks
  // for that once the video is ready. It needs a tap of its own: the phone forgets the first one after 5 seconds.
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let making = false;
  function markVideo() {
    const file = made[shapeKey()];
    if (!making) videoBtn.textContent = file && file.forPhotos ? "Save to Photos" : "Save";
    videoBtn.disabled = making || canVideo === null;
    for (const b of shapeBtns) b.disabled = making;
  }
  function say(text) {
    printStatus.textContent = text;
    printStatus.hidden = !$("collage").open;
    if ($("collage").open) print.layout(); // the line takes room
  }
  function download(file) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file.blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say("saved! look in your downloads.");
  }
  async function askPhotos(file) {
    videoBtn.disabled = true;
    try { await navigator.share({ files: [file.forPhotos] }); }
    catch (e) { if (!e || e.name !== "AbortError") download(file); } // AbortError: the person closed the menu
    markVideo();
  }
  /** `Tall` or `Wide` ends the name, so the two files sit side by side. A name of emoji only has no letters to put in it. */
  function fileName(key, ending) {
    const who = params.name ? HB.font.fileSafe(params.name) : "";
    return `${copy.snapshotFile}${who ? "-" + who : ""}-${key}.${ending}`;
  }
  async function make() {
    const key = shapeKey(), gif = canVideo === false;
    making = true;
    markVideo();
    progress(0);
    try {
      await checked;
      const blob = await (gif ? print.moving(progress) : print.video(progress));
      if (!$("collage").open) throw new Error("closed");
      const file = { blob, name: fileName(key, gif ? "gif" : "mp4") };
      const photo = !gif && apple && new File([blob], file.name, { type: "video/mp4" });
      if (photo && navigator.canShare && navigator.canShare({ files: [photo] })) file.forPhotos = photo;
      made[key] = file;
      if (file.forPhotos) say("your video is ready. in the next menu, tap save video.");
      else download(file);
    } catch {
      say("that did not work. try a screenshot instead.");
    }
    making = false;
    markVideo();
    if ($("collage").open) print.layout(); // the words on the button can take a row more
    function progress(done) { videoBtn.textContent = `Making ${Math.floor(done * 100)}%`; }
  }
  videoBtn.addEventListener("click", () => {
    const file = made[shapeKey()];
    if (!file) make();
    else if (file.forPhotos) askPhotos(file);
    else download(file);
  });
  function markUnlocked() {
    rewardOpen = true;
    rewardBtn.textContent = "♥ Open reward";
    rewardBtn.setAttribute("aria-disabled", "false");
    rewardBtn.classList.add("is-unlocked");
    updateGoals(game().GOALS, game().goals());
  }
  function unlockReward() {
    window.dispatchEvent(new Event("hb:reward"));
    markUnlocked();
    openCollage();
  }
  rewardBtn.addEventListener("click", () => {
    if (rewardOpen) openCollage();
    else { updateGoals(game().GOALS, game().goals()); openDialog($("goals")); }
  });
  $("btn-open-reward").addEventListener("click", () => { $("goals").close(); openCollage(); });

  /* ---------------- rotating hints + screen-reader announcements ---- */
  const HINTS = copy.hints(character, {
    coarse: window.matchMedia("(pointer: coarse)").matches,
    ground: HB.pack.scenery.ground,
    sceneryHint: HB.pack.scenery.hint,
  });
  let hintI = 0;
  const hint = $("hint");
  hint.textContent = HINTS[0];
  /* A line the world wants read (a combo's moment hint) takes the hint line for a while; the rotation waits. */
  let pinnedUntil = 0, pinTimer = 0;
  function swapHint(text) {
    hint.classList.add("swap");
    setTimeout(() => { hint.textContent = text; hint.classList.remove("swap"); }, 250);
  }
  function showHint(text, ms = 9000) {
    pinnedUntil = performance.now() + ms;
    clearTimeout(pinTimer);
    pinTimer = setTimeout(() => swapHint(HINTS[hintI]), ms);
    swapHint(text);
    announce(text);
  }
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(() => {
      if (performance.now() < pinnedUntil) return;
      hintI = (hintI + 1) % HINTS.length;
      hint.classList.add("swap");
      setTimeout(() => { hint.textContent = HINTS[hintI]; hint.classList.remove("swap"); }, 250);
    }, 5000);
  }
  const live = $("live");
  function announce(msg) { live.textContent = msg; }

  /* ---------------- preview only: look at a screen without earning it -----
     The landing page's demo shows the reward on request, `still` (no entrance) when it only repaints. This only opens the dialog: no goal, count, sound or
     celebration changes (unlockReward does those). boot.js sets HB.preview only when the spec came from the parent
     window, so a card served at /c/<slug> (window.CARD_SPEC) or a fixture has neither call. */
  function closeDialogs() {
    queue.length = 0;
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  }
  const previewOnly = HB.preview
    ? { closeDialogs, rewardView: () => ({ at: print ? print.at() : null, shape: shapeNow() }), previewReward(still = false, view = null) { closeDialogs(); nextAt = view ? view.at : null; nextShape = view ? view.shape : "portrait"; $("print").classList.toggle("is-still", still); openCollage(); } }
    : {};

  HB.ui = {
    openCard, updateGoals, announce, unlockReward, showHint, hasBegun,
    ...previewOnly,
  };
})(window.HB);
