import { describe, expect, test } from "bun:test";
import { assetPolicy } from "@hbm/spec";
import {
  COPY_MAX_BYTES,
  LENGTH_PRESETS,
  type SourceInfo,
  chooseRoute,
  clampWindow,
  clipCounter,
  describeWindow,
  fallbackPlan,
  formatTime,
  initialWindow,
  isWholeClip,
  lengthChoices,
  makingText,
  nudge,
  outputFrameRate,
  outputSize,
  sourceLengthProblem,
  sourceSizeProblem,
  startAtFraction,
  withLength,
  withStart,
} from "../app/design/clipTrim";

describe("the window", () => {
  test("a fresh pick is the first 10 seconds, or the whole clip when it is shorter", () => {
    expect(initialWindow(60)).toEqual({ start: 0, length: 10 });
    expect(initialWindow(12)).toEqual({ start: 0, length: 10 });
    expect(initialWindow(7.34)).toEqual({ start: 0, length: 7.3 }); // to a tenth, never past the last frame
    expect(initialWindow(3)).toEqual({ start: 0, length: 3 });
  });

  test("a window never leaves the video or passes the card's limit", () => {
    expect(clampWindow(30, { start: -4, length: 10 })).toEqual({ start: 0, length: 10 });
    expect(clampWindow(30, { start: 28, length: 10 })).toEqual({ start: 20, length: 10 });
    expect(clampWindow(8, { start: 0, length: 15 })).toEqual({ start: 0, length: 8 });
    expect(clampWindow(60, { start: 0, length: 40 }).length).toBe(assetPolicy.limits.video.maxSeconds);
  });

  test("a new length keeps the start, and slides back only when the video runs out", () => {
    expect(withLength(60, { start: 12, length: 10 }, 5)).toEqual({ start: 12, length: 5 });
    expect(withLength(60, { start: 12, length: 5 }, 15)).toEqual({ start: 12, length: 15 });
    expect(withLength(60, { start: 50, length: 5 }, 15)).toEqual({ start: 45, length: 15 });
  });

  test("the nudge moves the start half a second and stops at both ends", () => {
    const w = { start: 12, length: 10 };
    expect(nudge(60, w, 1)).toEqual({ start: 12.5, length: 10 });
    expect(nudge(60, w, -1)).toEqual({ start: 11.5, length: 10 });
    expect(nudge(60, { start: 0.2, length: 10 }, -1).start).toBe(0);
    expect(nudge(60, { start: 50, length: 10 }, 1).start).toBe(50);
    expect(withStart(60, w, 99).start).toBe(50);
  });

  test("a tap on the strip puts the middle of the window there", () => {
    expect(startAtFraction(60, { start: 0, length: 10 }, 0.5)).toEqual({ start: 25, length: 10 });
    expect(startAtFraction(60, { start: 0, length: 10 }, 0)).toEqual({ start: 0, length: 10 });
    expect(startAtFraction(60, { start: 0, length: 10 }, 1)).toEqual({ start: 50, length: 10 });
    expect(startAtFraction(60, { start: 0, length: 10 }, 7).start).toBe(50);
  });
});

describe("the length buttons", () => {
  const seconds = (d: number) => lengthChoices(d).map((c) => c.seconds);

  test("5, 10 and 15 s, with 10 s marked as the recommended one", () => {
    expect(LENGTH_PRESETS[LENGTH_PRESETS.length - 1]).toBe(assetPolicy.limits.video.maxSeconds);
    expect(seconds(60)).toEqual([5, 10, 15]);
    expect(lengthChoices(60).filter((c) => c.recommended).map((c) => c.label)).toEqual(["10 s"]);
  });

  test("a length longer than the video is hidden", () => {
    expect(seconds(12)).toEqual([5, 10, 12]);
    expect(seconds(10.02)).toEqual([5, 10]);
    expect(seconds(5)).toEqual([5]);
  });

  test("a video that ends between two buttons offers its whole length, and a very short one offers no choice", () => {
    expect(lengthChoices(7.34).map((c) => c.label)).toEqual(["5 s", "Whole clip"]);
    expect(lengthChoices(3)).toEqual([]);
  });
});

describe("text", () => {
  test("times read as m:ss, with a tenth only when there is one", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(12)).toBe("0:12");
    expect(formatTime(12.5)).toBe("0:12.5");
    expect(formatTime(65)).toBe("1:05");
    expect(describeWindow({ start: 12, length: 10 })).toBe("0:12 to 0:22");
    expect(describeWindow({ start: 12.5, length: 5 })).toBe("0:12.5 to 0:17.5");
  });

  test("the queue and progress lines", () => {
    expect(clipCounter(0, 3)).toBe("Clip 1 of 3");
    expect(clipCounter(0, 1)).toBe("");
    expect(makingText(0.4)).toBe("Making your clip... 40%");
    expect(makingText(1.2)).toBe("Making your clip... 100%");
  });
});

describe("the picked video", () => {
  test("a minute passes, with room for the 60.03 s a phone writes, and a longer one is refused plainly", () => {
    expect(sourceLengthProblem(60)).toBeNull();
    expect(sourceLengthProblem(60.03)).toBeNull();
    expect(sourceLengthProblem(60.6)).toBe("This video is over 1 minute. Trim it on your phone first, then add it.");
    expect(sourceLengthProblem(70)).not.toBeNull();
  });

  test("500 MB passes and a byte more is refused", () => {
    expect(sourceSizeProblem(500 * 1024 * 1024)).toBeNull();
    expect(sourceSizeProblem(500 * 1024 * 1024 + 1)).toContain("500 MB");
  });
});

describe("the stored size", () => {
  test("the short side is at most 720 and nothing is enlarged", () => {
    expect(outputSize(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(outputSize(1080, 1920)).toEqual({ width: 720, height: 1280 });
    expect(outputSize(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(outputSize(640, 360)).toEqual({ width: 640, height: 360 });
    expect(outputSize(160, 120)).toEqual({ width: 160, height: 120 });
  });

  test("both sides come out even", () => {
    expect(outputSize(1000, 563)).toEqual({ width: 1000, height: 564 });
    const { width, height } = outputSize(1281, 721);
    expect([width % 2, height % 2]).toEqual([0, 0]);
  });

  test("only a faster video is slowed down, to 30", () => {
    expect(outputFrameRate(60)).toBe(30);
    expect(outputFrameRate(59.94)).toBe(30);
    expect(outputFrameRate(30)).toBeUndefined();
    expect(outputFrameRate(30.01)).toBeUndefined(); // a 29.97 or 30.03 clip is not worth re-timing
    expect(outputFrameRate(24)).toBeUndefined();
    expect(outputFrameRate(null)).toBeUndefined();
  });
});

describe("copy or convert", () => {
  const small: SourceInfo = { videoCodec: "avc", audioCodec: "aac", width: 640, height: 360, rotation: 0, fps: 30, bytes: 2_000_000 };
  const whole = { start: 0, length: 8 };

  test("a small H.264 and AAC clip used whole is copied", () => {
    expect(chooseRoute(small, 8, whole)).toBe("copy");
    expect(chooseRoute({ ...small, audioCodec: null }, 8, whole)).toBe("copy");
    expect(chooseRoute(small, 8.04, whole)).toBe("copy");
  });

  test("anything else is converted", () => {
    expect(chooseRoute(small, 20, { start: 0, length: 10 })).toBe("convert"); // only part of it
    expect(chooseRoute(small, 8, { start: 1, length: 7 })).toBe("convert");
    expect(chooseRoute({ ...small, videoCodec: "hevc" }, 8, whole)).toBe("convert");
    expect(chooseRoute({ ...small, audioCodec: "opus" }, 8, whole)).toBe("convert");
    expect(chooseRoute({ ...small, width: 1280, height: 1280 }, 8, whole)).toBe("convert");
    expect(chooseRoute({ ...small, fps: 60 }, 8, whole)).toBe("convert");
    expect(chooseRoute({ ...small, rotation: 90 }, 8, whole)).toBe("convert");
    expect(chooseRoute({ ...small, bytes: COPY_MAX_BYTES + 1 }, 8, whole)).toBe("convert");
  });

  test("720 on the short side still counts as small", () => {
    expect(chooseRoute({ ...small, width: 1280, height: 720 }, 8, whole)).toBe("copy");
    expect(isWholeClip(8, { start: 0, length: 5 })).toBe(false);
  });
});

describe("when the browser cannot cut", () => {
  test("a clip that fits the card goes up as it is", () => {
    expect(fallbackPlan({ size: 25 * 1024 * 1024 }, 15).kind).toBe("keep");
    expect(fallbackPlan({ size: 1000 }, 15.04).kind).toBe("keep");
  });

  test("a longer or bigger one is told what to do", () => {
    for (const [size, seconds] of [[1000, 20], [26 * 1024 * 1024, 5]] as const) {
      const plan = fallbackPlan({ size }, seconds);
      expect(plan.kind === "refuse" && plan.message).toContain("15 seconds and 25 MB");
    }
  });
});
