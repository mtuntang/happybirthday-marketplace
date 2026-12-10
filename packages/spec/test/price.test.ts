import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCardSpec, priceFor } from "../src";

const demo = parseCardSpec(
  JSON.parse(readFileSync(join(import.meta.dir, "../../../apps/web/public/play/fixtures/demo.json"), "utf8")),
);

test("a card costs 500 cents in cad", () => {
  expect(priceFor(demo)).toEqual({ amountCents: 500, currency: "cad" });
});

test("callers cannot change the price by mutating a result", () => {
  priceFor(demo).amountCents = 1;
  expect(priceFor(demo).amountCents).toBe(500);
});
