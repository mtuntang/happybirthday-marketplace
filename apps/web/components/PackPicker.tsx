"use client";
import { activePacks } from "../app/design/draft";
import type { PackKind } from "@hbm/spec";

const LABELS: Record<PackKind, string> = { occasion: "Occasion", scenery: "Scenery", character: "Character" };

/** One pick-list: a radio per active pack, drawn as a thumbnail card. Options come from the catalog. */
export function PackPicker({ kind, value, onChange, group }: { kind: PackKind; value: string; onChange: (id: string) => void; group: string }) {
  return (
    <fieldset className="picker">
      <legend>{LABELS[kind]}</legend>
      <div className="picker-grid">
        {activePacks(kind).map((pack) => (
          <label key={pack.id} className="pack">
            <input type="radio" className="sr-only" name={`${group}-${kind}`} value={pack.id} checked={value === pack.id} onChange={() => onChange(pack.id)} />
            {/* `bun run thumbs` draws these from the pack's own art at a whole-number scale. Skip image optimisation and keep them crisp. */}
            <img src={`/thumbs/${kind}-${pack.id}.png`} alt={`${pack.name} ${kind}`} width={384} height={216} className="pack-thumb" />
            <span className="pack-name">{pack.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
