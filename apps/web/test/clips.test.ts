import { describe, expect, test } from "bun:test";
import { assetPolicy } from "@hbm/spec";
import { MAX_CLIP_MB, clipLengthProblem, isClip, planClip } from "../app/design/clips";

const file = (type: string, size = 1000, name = "x.bin") => ({ type, size, name });

describe("isClip", () => {
  test("a video type is a clip, and so is an untyped file with a clip extension", () => {
    expect(isClip(file("video/mp4"))).toBe(true);
    expect(isClip(file("video/x-msvideo"))).toBe(true); // routed to the clip path, which then refuses it
    expect(isClip(file("", 10, "IMG_0001.MOV"))).toBe(true);
    expect(isClip(file("image/png", 10, "a.png"))).toBe(false);
    expect(isClip(file("", 10, "a.png"))).toBe(false);
  });
});

describe("planClip", () => {
  test("mp4, webm and quicktime are kept as they are", () => {
    for (const type of ["video/mp4", "video/webm", "video/quicktime"] as const) expect(planClip(file(type))).toEqual({ kind: "keep", contentType: type });
  });

  test("a browser that gives no type is read by extension", () => {
    expect(planClip(file("", 10, "IMG_0001.MOV"))).toEqual({ kind: "keep", contentType: "video/quicktime" });
    expect(planClip(file("", 10, "a.webm"))).toEqual({ kind: "keep", contentType: "video/webm" });
    expect(planClip(file("", 10, "a.avi")).kind).toBe("refuse");
  });

  test("25 MB passes and a byte more is refused with the number", () => {
    expect(planClip(file("video/mp4", assetPolicy.limits.video.maxBytes)).kind).toBe("keep");
    const over = planClip(file("video/mp4", assetPolicy.limits.video.maxBytes + 1));
    expect(over.kind === "refuse" && over.message).toContain(`${MAX_CLIP_MB} MB`);
  });

  test("other video types are refused", () => {
    for (const type of ["video/x-msvideo", "video/ogg", "video/3gpp"]) expect(planClip(file(type)).kind, type).toBe("refuse");
  });
});

describe("clipLengthProblem", () => {
  test("15 seconds fits and a clip any longer is told to be trimmed", () => {
    expect(clipLengthProblem(3)).toBeNull();
    expect(clipLengthProblem(15)).toBeNull();
    expect(clipLengthProblem(15.04)).toBeNull(); // container rounding, not a longer clip
    expect(clipLengthProblem(15.5)).toBe("Trim it to 15 seconds first.");
    expect(clipLengthProblem(20)).toBe("Trim it to 15 seconds first.");
  });
});
