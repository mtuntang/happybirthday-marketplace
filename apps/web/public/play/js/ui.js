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
      li.textContent = `${got ? "★" : "☆"} ${g.secret && !got ? "???" : g.name} — ${g.desc}`;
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
  // inside its polaroid; with reduced motion it waits for the player's own controls instead. Every item the card keeps
  // in its own storage gets a Save link, and the dialog a "Download all" for the whole set.
  const OWN_ASSET = /^\/assets\/cards\/([0-9a-f-]{36})\//;
  const PER_PRINT = 4;
  /** Loop a clip with no jump and no blank frame: its last picture stays on top and fades while the clip starts again. */
  function goRound(video) {
    const last = document.createElement("canvas");
    last.className = "clip-last";
    last.hidden = true;
    video.after(last);
    video.addEventListener("ended", () => {
      if (video.closest("[data-away]")) return; // `sets` starts it again when its turn comes
      last.width = video.videoWidth; last.height = video.videoHeight;
      last.getContext("2d").drawImage(video, 0, 0);
      last.hidden = false;
      // The browser can show a video's new frame before it paints the page, so go back only once the picture above is up.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        last.animate([{ opacity: 1 }, { opacity: 0 }], 500).onfinish = () => { last.hidden = true; };
        video.currentTime = 0;
        if (!video.closest("[data-away]")) video.play().catch(() => {});
      }));
    });
  }
  function buildCollage() {
    const grid = $("collage-grid");
    grid.hidden = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // up to four photos sit side by side; more share four frames and take turns (see `sets`)
    const frames = reward.items.length > PER_PRINT ? Array.from({ length: PER_PRINT }, () => grid.appendChild(Object.assign(document.createElement("div"), { className: "print-stack" }))) : null;
    reward.items.forEach((item, i) => {
      const clip = /\.(mp4|webm|mov)$/.test(item.src);
      const fig = document.createElement("figure");
      fig.className = "polaroid print-item" + (item.wide ? " wide" : "") + (/\.gif$/.test(item.src) ? " is-gif" : "") + (clip ? " is-clip" : "");
      if (clip) {
        const video = document.createElement("video");
        video.src = item.src;
        video.setAttribute("aria-label", item.alt);
        video.muted = true;
        video.playsInline = true;
        video.preload = "metadata";
        fig.appendChild(video);
        if (reduced) { video.controls = true; video.loop = true; } else { video.autoplay = true; goRound(video); }
      } else {
        const img = document.createElement("img");
        img.src = item.src;
        img.alt = item.alt;
        img.decoding = "async";
        fig.appendChild(img);
      }
      if (OWN_ASSET.test(item.src)) {
        const save = document.createElement("a");
        save.className = "polaroid-save";
        save.href = `${item.src}?download=1`;
        save.download = "";
        save.textContent = "Save";
        save.setAttribute("aria-label", `Save ${clip ? "clip" : "photo"} ${i + 1}`);
        fig.appendChild(save);
      }
      if (!frames) return void grid.appendChild(fig);
      fig.toggleAttribute("data-away", i >= PER_PRINT);
      frames[i % PER_PRINT].appendChild(fig);
    });
    const own = OWN_ASSET.exec(reward.items[0] ? reward.items[0].src : "");
    if (own) {
      const all = $("collage-download");
      all.href = `/assets/cards/${own[1]}/all.zip`;
      all.hidden = false;
      $("collage-keep").hidden = false;
    }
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

  /* A reward of more than four photos is several prints: set 1 is photos 1-4, set 2 is 5-8 and so on. The frames change one
     after another. A last set that is short keeps the older photo in the frames it cannot fill. They take turns by
     themselves until the player uses the arrows; with reduced motion only the arrows change them. */
  const sets = (() => {
    const count = reward.kind === "collage" && reward.items.length > PER_PRINT ? Math.ceil(reward.items.length / PER_PRINT) : 1;
    const HOLD_S = 4, STAGGER_MS = 260;
    let at = 0, timer = 0, steps = [], auto = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frames = () => [...document.querySelectorAll("#collage-grid .print-stack")];
    const turn = (frame, set) => {
      const show = frame.children[Math.min(set, frame.children.length - 1)];
      for (const fig of frame.children) {
        const away = fig !== show, clip = fig.querySelector("video");
        fig.toggleAttribute("data-away", away);
        if (clip && away) clip.pause();
        else if (clip && clip.autoplay && clip.paused) { clip.currentTime = 0; clip.play().catch(() => {}); }
      }
    };
    const stop = () => { clearTimeout(timer); steps.forEach(clearTimeout); steps = []; };
    /** Long enough for the longest clip on show to play through. */
    const hold = () => Math.max(HOLD_S, ...[...document.querySelectorAll("#collage-grid .polaroid:not([data-away]) video")].map((v) => v.duration || 0));
    function show(set, still) {
      stop();
      at = (set + count) % count;
      $("print-set").textContent = `${at + 1}/${count}`;
      frames().forEach((frame, i) => { if (still) turn(frame, at); else steps.push(setTimeout(() => turn(frame, at), i * STAGGER_MS)); });
      if (auto) timer = setTimeout(() => { timer = setTimeout(() => show(at + 1), hold() * 1000); }, PER_PRINT * STAGGER_MS);
    }
    $("print-sets").hidden = count === 1;
    for (const [id, by] of [["print-prev", -1], ["print-next", 1]]) $(id).addEventListener("click", () => { auto = false; show(at + by); });
    return { start: () => { if (count > 1) show(at, true); }, stop, at: () => at, go: (set) => { if (count > 1) at = set % count; } };
  })();

  // The recipient's way to send a card of their own, starting from the same occasion. In a preview it would load the site inside its own frame.
  $("make-one").href = `/design?occasion=${encodeURIComponent(HB.pack.occasion.id)}&via=card`;
  $("make-one").hidden = !!HB.preview;

  // The print is drawn while its dialog is open: the dialog may wait its turn in the queue, so watch `open` itself.
  let print = null, canVideo = null, nextShape = "portrait"; // the reward opens tall, on every screen; a preview may ask for the other
  const videoBtn = $("print-video"), fileBtn = $("print-file"), printStatus = $("print-status");
  const made = {}; // the finished file of each shape (tall, wide), kept until the reward closes
  new MutationObserver(() => {
    if (!$("collage").open) { if (print) print.stop(); sets.stop(); game().pose(false); game().shape(null); for (const k in made) delete made[k]; return; }
    print ??= HB.createPrint({
      root: $("print"), stage: $("stage"), name: params.name, from: params.from,
      title: copy.collageTitle(params.name).replace(/ ♥$/, params.name ? " ♥" : "!"), lines: copy.startTitle,
    });
    // Whether the button saves a video or a GIF must be known before the first tap, so its words are true.
    HB.canMakeVideo().then((ok) => { canVideo = ok; markVideo(); });
    printStatus.hidden = true;
    game().pose(true);
    game().shape(nextShape);
    nextShape = "portrait";
    sets.start(); // first: its "1/3" widens the buttons below the print, and the print is sized for the room that is left
    print.start();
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

  /* ONE button saves the reward as a video. Its words follow what it will do for the shape on show: Save video (or Save GIF in a
     browser that cannot write video), Making 40%, and on a phone that can share files Share video, with a quiet Save beside it. */
  let making = false;
  function markVideo() {
    const file = made[shapeKey()];
    if (!making) videoBtn.textContent = file && file.file ? "Share video" : canVideo === false ? "Save GIF" : "Save video";
    videoBtn.disabled = making || canVideo === null;
    const keep = !!(file && file.file);
    if (fileBtn.hidden === keep) { fileBtn.hidden = !keep; if (print && $("collage").open) print.layout(); } // a button more can take a row
    fileBtn.disabled = making;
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
  async function share(file) {
    videoBtn.disabled = fileBtn.disabled = true;
    try { await navigator.share({ files: [file.file] }); } // a closed menu rejects with AbortError: that is the person's choice, not a fault
    catch (e) { if (!e || e.name !== "AbortError") say("that did not work. try save instead."); }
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
    sets.stop();
    try {
      const blob = await (gif ? print.moving(progress) : print.video(progress));
      if (!$("collage").open) throw new Error("closed");
      const file = { blob, name: fileName(key, gif ? "gif" : "mp4") };
      // A phone's share menu needs a fresh tap, and making the video took longer than the browser remembers the last one.
      const one = !gif && window.matchMedia("(pointer: coarse)").matches && new File([blob], file.name, { type: "video/mp4" });
      if (one && navigator.canShare && navigator.canShare({ files: [one] })) file.file = one;
      made[key] = file;
      if (file.file) say("your video is ready. tap share.");
      else download(file);
    } catch {
      say($("collage-download").hidden ? "that did not work. try a screenshot instead." : "that did not work. try download all instead.");
    }
    making = false;
    markVideo();
    if ($("collage").open) sets.start();
    function progress(done) { videoBtn.textContent = `Making ${Math.floor(done * 100)}%`; }
  }
  videoBtn.addEventListener("click", () => {
    const file = made[shapeKey()];
    if (!file) make();
    else if (file.file) share(file);
    else download(file);
  });
  fileBtn.addEventListener("click", () => { const file = made[shapeKey()]; if (file) download(file); });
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

  /* A hint is 11 px, so on a phone a long one takes two or three lines. Room is kept for the tallest hint of this card (the
     rotation and the surprise's own line), measured at this width, so the game does not move when one hint follows another. */
  function reserveHint() {
    const now = hint.textContent, before = hint.style.minHeight;
    hint.style.minHeight = "0";
    let tallest = 0;
    for (const text of [...HINTS, HB.game && HB.game.moment && HB.game.moment.hint].filter(Boolean)) { hint.textContent = text; tallest = Math.max(tallest, Math.ceil(hint.getBoundingClientRect().height)); }
    hint.textContent = now;
    hint.style.minHeight = `${tallest}px`;
    return hint.style.minHeight !== before;
  }
  reserveHint();
  window.addEventListener("resize", reserveHint);
  if (document.fonts) document.fonts.ready.then(() => { if (reserveHint()) window.dispatchEvent(new Event("resize")); });
  window.addEventListener("load", () => { if (reserveHint()) window.dispatchEvent(new Event("resize")); }); // the game is there now: its surprise's line counts too

  /* ---------------- preview only: look at a screen without earning it -----
     The landing page's demo shows the reward on request, `still` (no entrance) when it only repaints. This only opens the dialog: no goal, count, sound or
     celebration changes (unlockReward does those). boot.js sets HB.preview only when the spec came from the parent
     window, so a card served at /c/<slug> (window.CARD_SPEC) or a fixture has neither call. */
  function closeDialogs() {
    queue.length = 0;
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  }
  const previewOnly = HB.preview
    ? { closeDialogs, rewardView: () => ({ set: sets.at(), shape: shapeNow() }), previewReward(still = false, view = null) { closeDialogs(); sets.go(view ? view.set : 0); nextShape = view ? view.shape : "portrait"; $("print").classList.toggle("is-still", still); openCollage(); } }
    : {};

  HB.ui = {
    openCard, updateGoals, announce, unlockReward, showHint, hasBegun,
    ...previewOnly,
  };
})(window.HB);
