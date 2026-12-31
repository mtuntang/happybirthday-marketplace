// Saved cards always open. `saved-cards.json` holds cards as people saved them, each limit full. Only add to it: never change or remove a card.
import { expect, test } from "bun:test";
import { CATALOG, CARD_LIMITS, CardSpec, assetPolicy, wordingIds } from "../src";
import cards from "./saved-cards.json";

cards.forEach((card, i) => {
  test(`saved card ${i + 1} (${card.occasion}, ${card.scenery}, ${card.character}) opens with nothing changed`, () => {
    expect(CardSpec.parse(card)).toMatchObject(card as object);
  });
});

test("each occasion, scenery, pet and wording has a saved card, so none can be taken away", () => {
  const used = new Set(cards.flatMap((c) => [c.occasion, c.scenery, c.character, "wording" in c ? c.wording : ""]));
  const ids = [...CATALOG.occasion, ...CATALOG.scenery, ...CATALOG.character].map((p) => p.id);
  expect([...ids, ...wordingIds].filter((id) => !used.has(id)), "add a card with it to saved-cards.json").toEqual([]);
});

test("a new card takes no more photos than a saved card may hold", () => {
  expect(assetPolicy.maxItemsPerCard).toBeLessThanOrEqual(CARD_LIMITS.items);
});
