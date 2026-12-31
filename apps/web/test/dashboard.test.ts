import { describe, expect, test } from "bun:test";
import { formatDate } from "../lib/dates";
import { cardStatus, formatMoney, isLive, newestFirst, occasionName, nextStep, orderSummary, receiptHref } from "../lib/dashboard";

describe("dashboard state", () => {
  const until = new Date("2026-12-17T09:30:00.000Z");

  test("labels", () => {
    expect(cardStatus({ kind: "draft" }, null)).toBe("Draft");
    expect(cardStatus({ kind: "draft" }, until), "refunded after it was opened").toBe("Draft");
    expect(cardStatus({ kind: "open", until }, null)).toBe("Sent");
    expect(cardStatus({ kind: "open", until }, until)).toBe("Opened");
    expect(cardStatus({ kind: "closed" }, until)).toBe("Opened");
  });

  test("a deadline reads as the day and time on the reader's clock, not the UTC day", () => {
    const deadline = new Date("2027-02-21T02:00:00Z"); // paid at 6 pm in Vancouver, 7 days before
    const vancouver = formatDate(deadline, { time: true, timeZone: "America/Vancouver" }).replace(/\s/g, " ");
    expect(vancouver).toMatch(/^Feb\.? 20, 2027,? .*6:00 p\.m\./);
    expect(formatDate(deadline, { timeZone: "UTC" })).toMatch(/^Feb\.? 21, 2027$/);
  });

  test("a card is live once it has a paid order, whether or not it can still be edited", () => {
    expect(isLive({ kind: "draft" })).toBe(false);
    expect(isLive({ kind: "open", until })).toBe(true);
    expect(isLive({ kind: "closed" })).toBe(true);
  });

  test("an occasion shows its catalog name", () => {
    expect(occasionName("birthday")).not.toBe("birthday");
    expect(occasionName("retired-thing")).toBe("retired-thing");
  });
});

describe("orders on the dashboard", () => {
  const order = { status: "paid" as const, amountCents: 500, currency: "cad", paidAt: new Date("2026-12-10T09:30:00Z"), createdAt: new Date("2026-12-09T09:30:00Z"), receiptUrl: "https://pay.stripe.test/r/1" };

  test("money reads $8 CAD and $7 USD, and keeps the cents when there are some", () => {
    expect(formatMoney(800, "cad")).toBe("$8 CAD");
    expect(formatMoney(700, "usd")).toBe("$7 USD");
    expect(formatMoney(1234, "CAD")).toBe("$12.34 CAD");
  });

  test("a paid order shows its payment date, any other the day it was started", () => {
    expect(orderSummary(order)).toEqual({ amount: "$5 CAD", status: "paid", date: order.paidAt });
    expect(orderSummary({ ...order, status: "pending", paidAt: null })).toEqual({ amount: "$5 CAD", status: "not finished", date: order.createdAt });
    expect(orderSummary({ ...order, status: "refunded" }).status).toBe("refunded");
    expect(orderSummary({ ...order, status: "expired", paidAt: null }).status).toBe("expired, not charged");
  });

  test("a receipt link is shown only for https", () => {
    expect(receiptHref("https://pay.stripe.com/receipts/x")).toBe("https://pay.stripe.com/receipts/x");
    for (const bad of [null, "", "javascript:alert(1)", "http://pay.stripe.com/x", "data:text/html,x"]) expect(receiptHref(bad)).toBeNull();
  });

  test("orders are newest first", () => {
    const a = { id: "a", createdAt: new Date(1) };
    const b = { id: "b", createdAt: new Date(2) };
    expect(newestFirst([a, b]).map((o) => o.id)).toEqual(["b", "a"]);
  });
});

test("a payment that did not go through offers a next step, but only the newest one on a card that can be paid", () => {
  expect(nextStep({ status: "pending" }, true, true)).toBe("Finish paying");
  expect(nextStep({ status: "expired" }, true, true)).toBe("Try again");
  for (const status of ["paid", "refunded"] as const) expect(nextStep({ status }, true, true)).toBeNull();
  expect(nextStep({ status: "expired" }, false, true)).toBeNull();
  expect(nextStep({ status: "pending" }, true, false)).toBeNull();
});
