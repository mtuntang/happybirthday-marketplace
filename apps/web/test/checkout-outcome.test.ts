import { describe, expect, test } from "bun:test";
import { checkoutOutcome } from "../app/design/checkout";

describe("checkoutOutcome", () => {
  test("a 200 with a Stripe url redirects", () => {
    expect(checkoutOutcome(200, { url: "https://checkout.stripe.com/c/pay/cs_test_1" })).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/c/pay/cs_test_1" });
  });

  test("a url that is not http(s) is never followed", () => {
    expect(checkoutOutcome(200, { url: "javascript:alert(1)" }).kind).toBe("failed");
    expect(checkoutOutcome(200, {}).kind).toBe("failed");
  });

  test("an already paid card says where it lives", () => {
    expect(checkoutOutcome(409, { error: "already_live", link: "/c/abc" })).toEqual({ kind: "live", link: "/c/abc" });
  });

  test("a payment still clearing, a missing card, an outage and signed out each get their own message", () => {
    expect(checkoutOutcome(409, { error: "payment_in_progress" })).toMatchObject({ kind: "failed", message: expect.stringContaining("still being confirmed") });
    expect(checkoutOutcome(404, null)).toMatchObject({ kind: "failed", message: expect.stringContaining("no longer in your account") });
    expect(checkoutOutcome(503, null)).toMatchObject({ kind: "failed", message: expect.stringContaining("not available") });
    expect(checkoutOutcome(401, null)).toEqual({ kind: "signed_out" });
    expect(checkoutOutcome(500, "nonsense")).toMatchObject({ kind: "failed" });
  });
});
