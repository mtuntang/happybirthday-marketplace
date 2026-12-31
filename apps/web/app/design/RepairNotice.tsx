"use client";
import type { DamagedPart } from "@hbm/spec";
import { repairIntro, repairPasswordNote } from "../../lib/damaged";
import type { SaveStatus } from "./useCardSave";

export type Repair = { lost: DamagedPart[] };

/** The top of a repair: what was lost, and the one button that stores the card. Nothing is stored before that button. */
export function RepairNotice({ repair, repaired, onRepair, canSave, paid, status }: { repair: Repair; repaired: boolean; onRepair: () => void; canSave: boolean; paid: boolean; status: SaveStatus }) {
  return (
    <div className="repair-note" role="region" aria-label="Repair this card">
      {repairIntro(repair.lost) && <p>{repairIntro(repair.lost)}</p>}
      {repair.lost.includes("password") && <p>{repairPasswordNote()}</p>}
      {!repaired && (
        <>
          <button type="button" className={paid ? "btn btn-pink" : "btn"} disabled={!canSave} onClick={onRepair}>
            Save the repaired card
          </button>
          <p className="note">{canSave ? "Nothing is saved until you press this." : "Complete the marked boxes. Nothing is saved yet."}</p>
        </>
      )}
      {repaired && status.kind === "saved" && <p role="status">Your card is repaired and saved.</p>}
    </div>
  );
}
