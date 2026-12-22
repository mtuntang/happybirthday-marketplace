import { expect, test } from "bun:test";
import { priceFor } from "../src";

test("Canada pays 8 CAD", () => {
  expect(priceFor("CA")).toEqual({ amountCents: 800, currency: "cad" });
});

test("everyone else pays 7 USD: the US, other countries, and a country that is not known", () => {
  for (const country of ["US", "GB", null]) expect(priceFor(country)).toEqual({ amountCents: 700, currency: "usd" });
});

test("callers cannot change the price by mutating a result", () => {
  priceFor("CA").amountCents = 1;
  priceFor(null).amountCents = 1;
  expect(priceFor("CA").amountCents).toBe(800);
  expect(priceFor(null).amountCents).toBe(700);
});
