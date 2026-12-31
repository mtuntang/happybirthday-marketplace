import { describe, expect, test } from "bun:test";
import { outcomeOf } from "../app/design/saving";

describe("outcomeOf: the API's status codes, as the builder sees them", () => {
  test("2xx saved, 409 closed, 401 signed out", () => {
    expect(outcomeOf(200)).toEqual({ kind: "saved" });
    expect(outcomeOf(201)).toEqual({ kind: "saved" });
    expect(outcomeOf(409)).toEqual({ kind: "closed" });
    expect(outcomeOf(409, "closed")).toEqual({ kind: "closed" });
    expect(outcomeOf(401)).toEqual({ kind: "signed_out" });
  });

  test("a 409 that says the card changed elsewhere is not a closed card", () => {
    expect(outcomeOf(409, "changed_elsewhere")).toEqual({ kind: "changed" });
  });

  test("every other status is a failure with a message", () => {
    for (const status of [400, 403, 404, 415, 422, 500, 502]) {
      const outcome = outcomeOf(status);
      expect(outcome.kind).toBe("failed");
      expect(outcome.kind === "failed" && outcome.message.length).toBeGreaterThan(0);
    }
  });
});
