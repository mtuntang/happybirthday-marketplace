import { expect, test } from "bun:test";
import { SLUG_LENGTH, generateSlug } from "../src";

test("a slug is 22 base62 characters", () => {
  expect(SLUG_LENGTH).toBe(22);
  for (let i = 0; i < 1000; i++) expect(generateSlug()).toMatch(/^[0-9A-Za-z]{22}$/);
});

test("10,000 slugs are all different", () => {
  const slugs = new Set(Array.from({ length: 10_000 }, generateSlug));
  expect(slugs.size).toBe(10_000);
});
