/* ==========================================================================
   CHIPTUNE AUDIO (WebAudio, no files)
   Square/triangle oscillators + filtered noise. The AudioContext is created
   lazily on the first user gesture (browsers block autoplay otherwise).
   The ground's material (HB.pack.material.sound: { lowpass, gain }) shapes
   everything the engine plays: one low-pass BiquadFilter sits between the master
   gain and the speakers, set once when the context is made. A scenery with no
   sound block gets no filter and today's level. (The welcome song is an <audio>
   element, outside WebAudio, so the filter does not touch it.)
   ========================================================================== */
window.HB = window.HB || {};

(function (HB) {
  "use strict";

  let ac = null, master = null, noiseBuf = null, out = null;
  let muted = false;
  const MASTER = 0.22;
  const material = () => (HB.pack && HB.pack.material && HB.pack.material.sound) || null;
  const level = () => (muted ? 0 : MASTER * (material() ? material().gain : 1));
  try { muted = localStorage.getItem("hb-muted") === "1"; } catch (_) { /* file:// or private mode */ }

  function ensure() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      out = ac.destination;
      const m = material();
      if (m && m.lowpass) {
        out = ac.createBiquadFilter();
        out.type = "lowpass";
        out.frequency.value = m.lowpass;
        out.Q.value = 0.7; // no ringing at the cutoff: it should only dull the sound
        out.connect(ac.destination);
      }
      master = ac.createGain();
      master.gain.value = level();
      master.connect(out);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }

  function setMuted(v) {
    muted = v;
    try { localStorage.setItem("hb-muted", v ? "1" : "0"); } catch (_) { /* ignore */ }
    if (master) master.gain.setTargetAtTime(level(), ac.currentTime, 0.02);
  }

  /* one oscillator note with a tiny attack/decay envelope */
  function tone(freq, dur, { type = "square", vol = 0.3, slide = 0, at = 0 } = {}) {
    if (!ensure() || muted) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, { vol = 0.3, freq = 2000, q = 1, at = 0, type = "bandpass" } = {}) {
    if (!ensure() || muted) return;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  /* a pack's sound, as data: a list of notes { freq, dur, type, vol, slide, at } */
  // `noise: true` makes a note a filtered noise burst (a thump, a whump) at `freq`, instead of a tone.
  const play = (notes) => notes.forEach((n) => (n.noise ? noise(n.dur, n) : tone(n.freq, n.dur, n)));

  const sfx = {
    play,    // a pack's own sound: play([{ freq, dur, type, vol, slide, at, noise }])
    pop()    { noise(0.12, { vol: 0.5, freq: 1800, q: 0.7 }); tone(900, 0.06, { slide: -600, vol: 0.15 }); },
    voice()  { play(HB.pack.character.sounds.voice); },
    alert()  { play(HB.pack.character.sounds.alert); },
    jump()   { tone(300, 0.12, { slide: 500, vol: 0.15 }); },
    chomp()  { noise(0.05, { vol: 0.3, freq: 600, q: 2 }); },
    blow()   { noise(0.35, { vol: 0.35, freq: 900, q: 0.4, type: "lowpass" }); },
    fizz()   { noise(0.25, { vol: 0.15, freq: 4000, q: 0.5, type: "highpass" }); },
    launch() { tone(200, 0.5, { type: "triangle", slide: 700, vol: 0.12 }); noise(0.4, { vol: 0.08, freq: 3000 }); },
    boom()   { noise(0.7, { vol: 0.5, freq: 300, q: 0.5, type: "lowpass" }); noise(0.4, { vol: 0.12, freq: 5000, at: 0.08, type: "highpass" }); },
    unwrap() { noise(0.2, { vol: 0.25, freq: 2500, q: 0.6 }); [523, 659, 784].forEach((f, i) => tone(f, 0.1, { at: 0.08 * i, vol: 0.15 })); },
    unlock() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.12, { at: 0.07 * i, vol: 0.14 })); },
    relight(){ [392, 523].forEach((f, i) => tone(f, 0.1, { type: "triangle", at: 0.06 * i, vol: 0.2 })); },
    clank()  { noise(0.08, { vol: 0.35, freq: 3500, q: 3 }); tone(1900, 0.12, { type: "triangle", vol: 0.12, slide: -300 }); noise(0.08, { vol: 0.25, freq: 2800, q: 3, at: 0.09 }); tone(1600, 0.1, { type: "triangle", vol: 0.1, slide: -250, at: 0.09 }); },
    click()  { tone(1200, 0.03, { vol: 0.08 }); },
    /* The flyer's pass, from HB.pack.occasion.flyer.sound. Any of: `noise`, a looping
       noise swept `from` -> `to` Hz and swelling in and out (doppler-ish); `tone`, one
       note over the whole pass; `jingle`, short notes repeated every `gap` s. */
    flyer(dur = 3.5) {
      const { noise: n, tone: t1, jingle } = HB.pack.occasion.flyer.sound;
      if (!ensure() || muted) return;
      if (n) {
        const t = ac.currentTime;
        const s = ac.createBufferSource();
        s.buffer = noiseBuf;
        s.loop = true;
        const f = ac.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = n.q;
        f.frequency.setValueAtTime(n.from, t);
        f.frequency.exponentialRampToValueAtTime(n.to, t + dur);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(n.peak, t + dur * 0.45);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        s.connect(f).connect(g).connect(master);
        s.start(t);
        s.stop(t + dur + 0.05);
      }
      if (t1) tone(t1.freq, dur * 0.9, t1);
      if (jingle) {
        for (let i = 0; i * jingle.gap < dur; i++) tone(jingle.notes[i % jingle.notes.length], jingle.len, { ...jingle, at: i * jingle.gap });
      }
    },
    roll()   { noise(0.6, { vol: 0.35, freq: 1200, q: 0.5 }); tone(500, 0.5, { type: "sawtooth", vol: 0.05, slide: 600 }); },
    twinkle(){ [1568, 2093, 2637].forEach((f, i) => tone(f, 0.08, { type: "triangle", at: 0.05 * i, vol: 0.1 })); },
  };

  /* --- the occasion's song (HB.pack.occasion.song: note table, melody, beat, optional voices) --- */
  let songTimer = null;

  function playSong(onEnd) {
    if (!ensure()) return 0;
    stopSong();
    const { beat, notes, melody, voices = [{ type: "square", vol: 0.16 }, { type: "triangle", vol: 0.22, pitch: 0.5 }] } = HB.pack.occasion.song;
    let at = 0;
    for (const { line = melody, type, vol, pitch = 1 } of voices) {
      at = 0.05;
      for (const [chord, b] of line) {
        for (const n of [chord].flat()) if (n) tone(notes[n] * pitch, b * beat * 0.9, { type, vol, at });
        at += b * beat;
      }
    }
    songTimer = setTimeout(() => { songTimer = null; onEnd && onEnd(); }, at * 1000);
    return at;
  }
  function stopSong() {
    // scheduled notes cannot be cancelled individually, so briefly duck the master
    if (songTimer) {
      clearTimeout(songTimer);
      songTimer = null;
      if (master) {
        master.disconnect();
        master = ac.createGain();
        master.gain.value = level();
        master.connect(out);
      }
    }
  }

  HB.audio = {
    ensure, sfx, playSong, stopSong,
    isMuted: () => muted, setMuted,
    context: () => ac,
  };
})(window.HB);
