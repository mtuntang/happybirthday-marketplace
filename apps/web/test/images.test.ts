import { describe, expect, test } from "bun:test";
import { assetPolicy } from "@hbm/spec";
import { MAX_LONG_SIDE, fitWithin, planImage } from "../app/design/images";
import { describeFailure, refusalMessage } from "../app/design/uploads";

const file = (type: string, size = 1000, name = "x") => ({ type, size, name });

describe("planImage", () => {
  test("photos are redrawn, which also strips their EXIF", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"] as const) expect(planImage(file(type))).toEqual({ kind: "redraw", contentType: type });
  });

  test("a photo over the byte limit is still redrawn: shrinking it is what brings it under", () => {
    expect(planImage(file("image/jpeg", assetPolicy.limits.image.maxBytes * 3)).kind).toBe("redraw");
  });

  test("a GIF keeps its bytes up to the limit, and over it is refused with a reason", () => {
    expect(planImage(file("image/gif", assetPolicy.limits.image.maxBytes))).toEqual({ kind: "keep", contentType: "image/gif" });
    const over = planImage(file("image/gif", assetPolicy.limits.image.maxBytes + 1));
    expect(over.kind).toBe("refuse");
    expect(over.kind === "refuse" && over.message).toMatch(/GIF is over 5 MB/);
  });

  test("HEIC is refused with the way out, by type or, when the browser gives none, by name", () => {
    for (const f of [file("image/heic"), file("image/heif"), file("", 10, "IMG_0001.HEIC"), file("", 10, "a.heif")]) {
      const plan = planImage(f);
      expect(plan.kind).toBe("refuse");
      expect(plan.kind === "refuse" && plan.message).toMatch(/Convert it to JPEG first/);
    }
  });

  test("SVG and everything else are refused", () => {
    for (const type of ["image/svg+xml", "text/html", "application/pdf", "image/bmp", "image/tiff", "image/avif", "video/mp4", ""]) {
      expect(planImage(file(type, 10, "x.bin")).kind, type).toBe("refuse");
    }
  });
});

describe("fitWithin", () => {
  test("scales the long side down to the limit and keeps the shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: MAX_LONG_SIDE, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: MAX_LONG_SIDE });
    expect(fitWithin(5000, 5000)).toEqual({ width: MAX_LONG_SIDE, height: MAX_LONG_SIDE });
  });

  test("never scales up", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(MAX_LONG_SIDE, 10)).toEqual({ width: MAX_LONG_SIDE, height: 10 });
  });

  test("a sliver keeps at least one pixel", () => {
    expect(fitWithin(100_000, 3)).toEqual({ width: MAX_LONG_SIDE, height: 1 });
  });
});

describe("what the buyer is told", () => {
  test("every reason checkUpload gives has a sentence, and the numbers come from the policy", () => {
    expect(Object.keys(refusalMessage).sort()).toEqual(["empty", "quota", "size", "too-large", "too-many", "too-many-videos", "type"]);
    expect(refusalMessage["too-large"]).toContain(`${assetPolicy.limits.image.maxBytes / (1024 * 1024)} MB for a photo`);
    expect(refusalMessage["too-large"]).toContain(`${assetPolicy.limits.video.maxBytes / (1024 * 1024)} MB for a clip`);
    expect(refusalMessage["too-many"]).toContain(String(assetPolicy.maxItemsPerCard));
    expect(refusalMessage["too-many-videos"]).toContain(String(assetPolicy.maxVideosPerCard));
  });

  test("a refused upload says why, and any other failure says to try again", () => {
    expect(describeFailure(422, { error: "upload_refused", reason: "too-large" })).toBe(refusalMessage["too-large"]);
    expect(describeFailure(422, { error: "upload_refused", reason: "nonsense" })).toMatch(/try again/);
    expect(describeFailure(401, null)).toMatch(/signed out/);
    expect(describeFailure(404, null)).toMatch(/no longer in your account/);
    expect(describeFailure(409, { error: "closed" })).toMatch(/edit window/);
    expect(describeFailure(500, null)).toMatch(/try again/);
  });
});
