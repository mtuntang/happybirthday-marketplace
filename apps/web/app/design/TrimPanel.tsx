"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { frameStrip } from "./clipConvert";
import { type Cut, NUDGE_SECONDS, describeCut, formatTime, initialCut, lengthChoices, nudge, usableSeconds, withLength, withStart } from "./clipTrim";

/** How many pictures the strip is made of. */
const FRAMES = 9;
const BIG_STEP = 5;

/**
 * The step where a buyer picks which moment of a video to show, inline in the collage editor. A big preview loops only the chosen
 * part, length buttons say how much, and a strip of frames carries a box to drag over the moment. The box is a slider for the
 * keyboard, and two buttons move it half a second for a finger that is too coarse. All the arithmetic is in `clipTrim.ts`.
 */
export function TrimPanel({ file, duration, counter, onUse, onCancel }: { file: File; duration: number; counter: string; onUse: (cut: Cut) => void; onCancel: () => void }) {
  const usable = usableSeconds(duration);
  const [cut, setCut] = useState<Cut>(() => initialCut(duration));
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [url, setUrl] = useState<string | null>(null);
  const [frames, setFrames] = useState<(string | null)[]>(() => Array(FRAMES).fill(null));
  const video = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const grab = useRef<number | null>(null);

  const choices = lengthChoices(duration);
  const maxStart = Math.max(usable - cut.length, 0);

  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  // Bring the whole panel on screen, not just its title: once now, and again when the video has its real height.
  const reveal = () => title.current?.closest(".trim")?.scrollIntoView({ block: "nearest" });
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    reveal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void frameStrip(file, duration, FRAMES, 96, (i, frame) => setFrames((all) => all.map((f, j) => (j === i ? frame : f))), controller.signal);
    return () => controller.abort();
  }, [file, duration]);

  // The preview loops the chosen part: it jumps to the start whenever the part moves and again each time it reaches the end.
  useEffect(() => {
    const v = video.current;
    if (v === null || url === null) return;
    if (Math.abs(v.currentTime - cut.start) > 0.05) v.currentTime = cut.start;
    let frame = 0;
    const tick = () => {
      if (v.ended || (!v.paused && v.currentTime >= cut.start + cut.length - 0.03)) {
        v.currentTime = cut.start;
        if (v.ended) void v.play().catch(() => {});
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cut.start, cut.length, url]);

  useEffect(() => {
    if (video.current) video.current.muted = !sound; // the attribute alone is not read again after the first render
  }, [sound]);

  const timeAt = (e: PointerEvent) => {
    const rect = strip.current!.getBoundingClientRect();
    return Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1) * usable;
  };

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const at = timeAt(e);
    const inside = at >= cut.start && at <= cut.start + cut.length;
    grab.current = inside ? at - cut.start : cut.length / 2; // a tap outside the box puts the box's middle there, and a drag carries on from it
    strip.current!.setPointerCapture(e.pointerId);
    setCut((c) => withStart(duration, c, at - grab.current!));
    slider.current?.focus({ preventScroll: true });
  }

  function onPointerMove(e: PointerEvent) {
    if (grab.current === null) return;
    const at = timeAt(e);
    setCut((c) => withStart(duration, c, at - grab.current!));
  }

  const onPointerUp = () => {
    grab.current = null;
  };

  function onKey(e: KeyboardEvent) {
    const by = { ArrowLeft: -NUDGE_SECONDS, ArrowDown: -NUDGE_SECONDS, ArrowRight: NUDGE_SECONDS, ArrowUp: NUDGE_SECONDS, PageDown: -BIG_STEP, PageUp: BIG_STEP }[e.key];
    if (by !== undefined) setCut((c) => withStart(duration, c, c.start + by));
    else if (e.key === "Home") setCut((c) => withStart(duration, c, 0));
    else if (e.key === "End") setCut((c) => withStart(duration, c, usable));
    else return;
    e.preventDefault();
  }

  const togglePlay = () => {
    const v = video.current;
    if (v === null) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  return (
    <section className="trim" aria-labelledby="trim-title" onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      {counter && <p className="trim-counter">{counter}</p>}
      <h3 id="trim-title" className="trim-title" tabIndex={-1} ref={title}>
        Choose the part to show
      </h3>
      <p className="note trim-file">{file.name}</p>

      <div className="trim-stage">
        {/* a muted loop of just the chosen part: `#t` is not used because the part moves while the buyer chooses */}
        {url !== null && <video ref={video} src={url} muted playsInline autoPlay={!reduced} preload="auto" aria-label="Preview of the part you chose" onLoadedMetadata={reveal} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />}
        <button type="button" className="btn trim-sound" onClick={() => setSound((s) => !s)}>
          {sound ? "Turn sound off" : "Turn sound on"}
        </button>
        {reduced && (
          <button type="button" className="btn trim-play" onClick={togglePlay}>
            {playing ? "Pause preview" : "Play preview"}
          </button>
        )}
      </div>

      <p className="trim-range">{describeCut(cut)}</p>

      {choices.length > 0 && (
        <>
          <div className="trim-lengths" role="group" aria-label="How long">
            {choices.map((c) => (
              <button key={c.seconds} type="button" className="btn" aria-pressed={Math.abs(cut.length - c.seconds) < 0.05} onClick={() => setCut((now) => withLength(duration, now, c.seconds))}>
                <span className="trim-len">{c.label}</span>
                {c.recommended && <span className="trim-rec">recommended</span>}
              </button>
            ))}
          </div>

          <div className="trim-strip" ref={strip} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            {frames.map((frame, i) => (
              <span key={i} className="trim-frame" style={frame ? { backgroundImage: `url(${frame})` } : undefined} />
            ))}
            <div
              ref={slider}
              className="trim-window"
              role="slider"
              tabIndex={0}
              aria-label="Where your clip starts"
              aria-valuemin={0}
              aria-valuemax={maxStart}
              aria-valuenow={cut.start}
              aria-valuetext={describeCut(cut)}
              onKeyDown={onKey}
              style={{ "--trim-start": (cut.start / usable) * 100, "--trim-length": (cut.length / usable) * 100 } as React.CSSProperties}
            />
          </div>
          <p className="trim-axis" aria-hidden="true">
            <span>{formatTime(0)}</span>
            <span>{formatTime(usable)}</span>
          </p>

          <p className="note trim-hint">Drag the box to pick the moment.</p>

          <div className="trim-nudges" role="group" aria-label="Move the start a little">
            <button type="button" className="btn" disabled={cut.start <= 0} onClick={() => setCut((c) => nudge(duration, c, -1))}>
              {NUDGE_SECONDS} s earlier
            </button>
            <button type="button" className="btn" disabled={cut.start >= maxStart} onClick={() => setCut((c) => nudge(duration, c, 1))}>
              {NUDGE_SECONDS} s later
            </button>
          </div>
        </>
      )}

      <div className="trim-actions">
        <button type="button" className="btn btn-pink btn-big" onClick={() => onUse(cut)}>
          Use this clip
        </button>
        <button type="button" className="btn trim-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
