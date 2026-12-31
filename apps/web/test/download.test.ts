import { describe, expect, test } from "bun:test";
import { CardSpec, parseAssetKey } from "@hbm/spec";
import { downloadItems, fileSafe, saveName, zipName } from "../lib/download";

const CARD = "e73dd888-75f6-4908-924e-168d9bd420ba";
const file = (n: number, ext: string) => `/assets/cards/${CARD}/c4fbef63-865c-4fae-9809-4fdf5f20b6${String(n).padStart(2, "0")}.${ext}`;
const spec = (name: string, exts: string[]) =>
  CardSpec.parse({
    v: 1,
    occasion: "birthday",
    scenery: "meadow",
    character: "pup",
    recipient: { name, age: 7 },
    message: { body: "Cake.", from: "Alex" },
    lock: { opensOn: null, password: null },
    reward: { kind: "collage", items: exts.map((ext, i) => ({ src: file(i, ext), alt: "" })) },
  });

describe("what a recipient saves", () => {
  test("files are numbered in collage order and keep their extension", () => {
    expect(downloadItems(spec("Maya", ["jpg", "mp4", "gif", "mov"])).map((i) => i.entry)).toEqual(["01.jpg", "02.mp4", "03.gif", "04.mov"]);
  });

  test("a letter has no files", () => {
    const letter = { ...spec("Maya", ["jpg"]), reward: { kind: "letter" as const, paragraphs: ["Hi"], sign: "x" } };
    expect(downloadItems(letter)).toEqual([]);
  });

  test("the zip and each saved file are named after the recipient", () => {
    const s = spec("Maya R.", ["jpg", "mp4"]);
    expect(zipName(s)).toBe("maya-r-pixel-party.zip");
    const second = downloadItems(s)[1]!.key;
    expect(saveName(s, second)).toBe("maya-r-02.mp4");
  });

  test("a name with nothing a file name can hold falls back to the product's name", () => {
    const s = spec("♥♥", ["png"]);
    expect(fileSafe("♥♥")).toBe("");
    expect(zipName(s)).toBe("pixel-party.zip");
    expect(saveName(s, downloadItems(s)[0]!.key)).toBe("01.png");
  });

  test("a name of emoji only falls back too, and a name with an emoji keeps its letters", () => {
    expect(zipName(spec("😀🎂", ["png"]))).toBe("pixel-party.zip");
    expect(zipName(spec("Sam 😀", ["png"]))).toBe("sam-pixel-party.zip");
  });

  test("a key the card no longer shows keeps its own file name", () => {
    const s = spec("Maya", ["jpg"]);
    const gone = parseAssetKey(`cards/${CARD}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`)!;
    expect(saveName(s, gone)).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png");
  });

  test("a name never puts a quote, a slash or a newline in a header", () => {
    expect(fileSafe('a"b/c\nd\r\ne')).toBe("a-b-c-d-e");
  });
});
