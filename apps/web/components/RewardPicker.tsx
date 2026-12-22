"use client";
import type { ReactElement } from "react";
import type { RewardChoice } from "../lib/sample-reward";

const INK = "#241c3a";
const CREAM = "#fff9eb";
const ROSE = "#b3235e";

/** A 64 x 36 pixel picture, drawn a pixel at a time so it matches the pack thumbnails. `rows` use `#` for a filled pixel. */
function Pixels({ rows, x, y, fill }: { rows: string[]; x: number; y: number; fill: string }) {
  return rows.flatMap((row, r) => [...row].map((ch, c) => (ch === "#" ? <rect key={`${r}-${c}`} x={x + c} y={y + r} width={1} height={1} fill={fill} /> : null)));
}

const HEART = [".##.##.", "#######", ".#####.", "..###..", "...#..."];
const FLAP = Array.from({ length: 19 }, (_, i) => Math.floor(i * 0.58));

/** An envelope with a heart seal. */
const LetterThumb = () => (
  <>
    <rect x={12} y={9} width={40} height={22} fill={INK} />
    <rect x={13} y={10} width={38} height={20} fill={CREAM} />
    {FLAP.map((dy, i) => (
      <g key={i} fill={INK}>
        <rect x={13 + i} y={10 + dy} width={1} height={1} />
        <rect x={50 - i} y={10 + dy} width={1} height={1} />
      </g>
    ))}
    <Pixels rows={HEART} x={29} y={16} fill={ROSE} />
  </>
);

/** Three polaroids. */
const PhotosThumb = () => (
  <>
    {[
      { x: 6, y: 11, sky: "#55c8ff" },
      { x: 38, y: 11, sky: "#ff9952" },
      { x: 22, y: 5, sky: "#ff94bb" },
    ].map(({ x, y, sky }) => (
      <g key={x}>
        <rect x={x} y={y} width={20} height={24} fill={INK} />
        <rect x={x + 1} y={y + 1} width={18} height={22} fill="#fff" />
        <rect x={x + 2} y={y + 2} width={16} height={15} fill={sky} />
        <rect x={x + 2} y={y + 12} width={16} height={5} fill="#5072dd" />
        <rect x={x + 12} y={y + 4} width={3} height={3} fill="#ffda52" />
      </g>
    ))}
  </>
);

const OPTIONS: { id: RewardChoice; name: string; Thumb: () => ReactElement }[] = [
  { id: "letter", name: "Letter", Thumb: LetterThumb },
  { id: "collage", name: "Photos & videos", Thumb: PhotosThumb },
];

/**
 * What the recipient unlocks at the end. Looks like a pack picker. Choosing an option, even the one already chosen, calls
 * `onChoose`, so a visitor can open the reward again from where they are. The radio is read by its label alone.
 */
export function RewardPicker({ value, onChoose }: { value: RewardChoice; onChoose: (choice: RewardChoice) => void }) {
  return (
    <fieldset className="picker reward-picker">
      <legend>Reward</legend>
      <div className="picker-grid">
        {OPTIONS.map(({ id, name, Thumb }) => (
          <label key={id} className="pack">
            <input type="radio" className="sr-only" name="landing-reward" value={id} checked={value === id} onChange={() => onChoose(id)} onClick={() => value === id && onChoose(id)} />
            <svg className="pack-thumb" viewBox="0 0 64 36" shapeRendering="crispEdges" aria-hidden width={384} height={216}>
              <Thumb />
            </svg>
            <span className="pack-name">{name}</span>
          </label>
        ))}
      </div>
      {value === "collage" && <p className="note reward-note">Sample photos and video made with AI.</p>}
    </fieldset>
  );
}
