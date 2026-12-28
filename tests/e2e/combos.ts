// Every occasion x scenery x character the catalog lists, as a card spec each.
// The list derives from the catalog, so a new pack joins the combinations by
// being added there.
import type { Page } from "@playwright/test";
import { CATALOG } from "../../packages/spec/src/catalog";
import { hashAnswer } from "../../packages/spec/src/hash";
import { closeGoals, openCard } from "./card";
import type { Variant } from "./checkpoints";
import { advance } from "./determinism";
import { unlock } from "./unlock";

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

/** The nine city-rooftop cards of birthday, Christmas and anniversary: each has a hidden surprise of its own. */
export const ROOFTOP_SURPRISES = ["birthday", "christmas", "anniversary"].flatMap((o) => ["pup", "cat", "bunny"].map((c) => `${o}-city-rooftop-${c}`));

/** The nine Moon cards of the same three occasions. */
export const MOON_SURPRISES = ROOFTOP_SURPRISES.map((id) => id.replace("city-rooftop", "moon"));

/** The combination parity.spec.ts already pins for both legacy cards. */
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

/** Open a card that exists only in this test. `extra` adds top-level card fields, such as `wording`. */
export async function openCombo(page: Page, combo: Combo, recipient?: { name: string; age: number | null }, extra: Record<string, unknown> = {}) {
  await page.route("**/play/fixtures/inline.json", (route) => route.fulfill({ json: { ...comboSpec(combo, recipient), ...extra } }));
  await openCard(page, "fixtures/inline.json");
}

/** Everything that went wrong on the page, except the pixel font the tests block on purpose. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/\/fonts\/|packs\/moments\//.test(m.location().url)) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Run the fake clock in `step` ms steps (100 unless given) until `done` holds. */
export async function until(page: Page, what: string, done: () => Promise<boolean>, maxMs = 20_000, step = 100) {
  for (let waited = 0; waited < maxMs; waited += step) {
    if (await done()) return;
    await advance(page, step);
  }
  throw new Error(`gave up waiting for ${what}`);
}

/** Unlock, sit through the goals popup, close it, and let the welcome flyby pass. */
export async function startParty(page: Page) {
  await unlock(page, PASSWORD);
  await advance(page, 3100); // the goals popup opens 3 s after the party starts
  await closeGoals(page);
  await advance(page, 9000); // closing it schedules the welcome flyby 1.5 s out; let it cross
}
