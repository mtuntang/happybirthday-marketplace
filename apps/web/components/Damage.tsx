import type { DamagedPart, EditState } from "@hbm/spec";
import Link from "next/link";
import { DAMAGE_CAUSE, HELP_ADDRESS, damageWay, damageWhat } from "../lib/damaged";

/** What My Cards says about a card it cannot read: what is damaged, why, and what to do. */
export function Damage({ id, lost, state }: { id: string; lost: readonly DamagedPart[]; state: EditState }) {
  const way = damageWay(state, lost);
  return (
    <div className="damage">
      <p className="damage-what">{damageWhat(lost)}</p>
      <p className="damage-why">{DAMAGE_CAUSE}</p>
      <p className="damage-way">{way.text}</p>
      {!way.repair && HELP_ADDRESS && (
        <p className="damage-help">
          Write to <a href={`mailto:${HELP_ADDRESS}`}>{HELP_ADDRESS}</a> and we will help.
        </p>
      )}
      {way.repair && (
        <div className="card-actions">
          <Link href={`/design/repair?card=${encodeURIComponent(id)}`} className="btn btn-pink">
            Repair this card
          </Link>
        </div>
      )}
    </div>
  );
}
