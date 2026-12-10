// Every occasion x scenery x character the catalog lists, as a card spec each.
// The list derives from the catalog, so a new pack joins the combinations by
// being added there.
import { CATALOG } from "../../packages/spec/src/catalog";
import { hashAnswer } from "../../packages/spec/src/hash";
import type { Variant } from "./checkpoints";

export interface Combo {
  /** `occasion-scenery-character`, e.g. `christmas-snowy-night-cat`. Names the goldens. */
  id: string;
  occasion: string;
  scenery: string;
  character: string;
}

export const COMBOS: Combo[] = CATALOG.occasion.flatMap((o) =>
  CATALOG.scenery.flatMap((s) =>
    CATALOG.character.map((c) => ({ id: `${o.id}-${s.id}-${c.id}`, occasion: o.id, scenery: s.id, character: c.id })),
  ),
);

/** The combination parity.spec.ts already pins with the original repos' goldens. */
export const ORIGINAL = "birthday-meadow-pup";

export const PASSWORD = "SNOWBALL";

/** A card that exists only in a test: the same recipient, lock and reward for every combination. */
export const comboSpec = (c: Combo, recipient: { name: string; age: number | null } = { name: "Mia", age: 7 }) => ({
  v: 1,
  occasion: c.occasion,
  scenery: c.scenery,
  character: c.character,
  recipient,
  message: { body: "", from: "" },
  lock: { opensOn: "2026-12-25", password: { ...hashAnswer(PASSWORD, "exact"), hint: "WHAT YOU ROLL AND THROW IN WINTER" } },
  reward: { kind: "letter" as const, paragraphs: ["You did every goal!"], sign: "with love ♥" },
});

/** The shape `capture()` wants, for a combination's spec. */
export const comboVariant = (c: Combo): Variant => ({ name: c.id, spec: "fixtures/inline.json", password: PASSWORD });
