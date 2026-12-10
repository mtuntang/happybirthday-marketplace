import { describe, expect, test } from "bun:test";
import { isLive, occasionName, stateLabel } from "../lib/dashboard";

describe("dashboard state", () => {
  const until = new Date("2026-12-17T09:30:00.000Z");

  test("labels", () => {
    expect(stateLabel({ kind: "draft" })).toBe("draft");
    expect(stateLabel({ kind: "open", until })).toBe("editable until 2026-12-17");
    expect(stateLabel({ kind: "closed" })).toBe("final");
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
