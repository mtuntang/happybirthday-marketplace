import { describe, expect, test } from "bun:test";
import { EDIT_WINDOW_DAYS, editState, editableUntilFor, type OrderFacts } from "../src";

const until = new Date("2026-03-08T12:00:00.000Z");
const paid: OrderFacts = { status: "paid", editableUntil: until };
const ms = (d: Date, delta: number) => new Date(d.getTime() + delta);

describe("editState", () => {
  test("no orders is a draft", () => {
    expect(editState([], until)).toEqual({ kind: "draft" });
  });

  test("pending, expired and refunded orders leave the card a draft", () => {
    const orders: OrderFacts[] = [
      { status: "pending", editableUntil: null },
      { status: "expired", editableUntil: null },
      // A refund keeps the old deadline on the row. It still must not open the card.
      { status: "refunded", editableUntil: until },
    ];
    expect(editState(orders, ms(until, -1000))).toEqual({ kind: "draft" });
  });

  test("a paid order is open until editableUntil", () => {
    expect(editState([paid], ms(until, -1))).toEqual({ kind: "open", until });
  });

  test("the card closes at exactly editableUntil", () => {
    expect(editState([paid], until)).toEqual({ kind: "closed" });
    expect(editState([paid], ms(until, 1))).toEqual({ kind: "closed" });
  });

  test("a paid order beside a refunded one decides the state", () => {
    const refunded: OrderFacts = { status: "refunded", editableUntil: ms(until, -86_400_000) };
    expect(editState([refunded, paid], ms(until, -1))).toEqual({ kind: "open", until });
  });

  test("a paid order with no deadline is closed, never open", () => {
    expect(editState([{ status: "paid", editableUntil: null }], until)).toEqual({ kind: "closed" });
  });
});

describe("editableUntilFor", () => {
  test("the window is 7 days", () => {
    expect(EDIT_WINDOW_DAYS).toBe(7);
    const paidAt = new Date("2026-03-01T12:00:00.000Z");
    expect(editableUntilFor(paidAt).toISOString()).toBe("2026-03-08T12:00:00.000Z");
  });
});
