import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCardSpec } from "@hbm/spec";
import { injectSpec, isSlug, jsonForScript, notFoundHtml } from "../lib/card-page";

const ORIGIN = "https://cards.example";
const PLAY = join(import.meta.dir, "../public/play");
const engineHtml = readFileSync(join(PLAY, "index.html"), "utf8");
const demo = () => JSON.parse(readFileSync(join(PLAY, "fixtures/demo.json"), "utf8"));

/** What a browser's script would see: parse the `window.CARD_SPEC = ...;` statement back out of the page. */
function embeddedSpec(page: string): unknown {
  const match = /<script>window\.CARD_SPEC = ([\s\S]*?);<\/script>/.exec(page);
  if (!match) throw new Error("no CARD_SPEC script in the page");
  return JSON.parse(match[1]!);
}

const hostile = [
  "</script><script>alert(1)</script>",
  "<!--",
  "<!-- <script>",
  "]]></script>",
  "a\u2028b\u2029c",
  "&lt;&amp;",
  "$& $1 $` $'",
  "</SCRIPT >",
];

describe("jsonForScript", () => {
  test.each(hostile)("%j cannot break out of a script, and still round-trips", (text) => {
    const out = jsonForScript({ text });
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual({ text });
  });

  test("the escapes are the \\u003c style the brief names", () => {
    expect(jsonForScript("<>&\u2028\u2029")).toBe('"\\u003c\\u003e\\u0026\\u2028\\u2029"');
  });
});

describe("injectSpec", () => {
  test("puts <base> first in <head> and the spec just before boot.js", () => {
    const page = injectSpec(engineHtml, parseCardSpec(demo()), ORIGIN);
    expect(page.indexOf("<head>")).toBeLessThan(page.indexOf('<base href="/play/" />'));
    expect(page.indexOf('<base href="/play/" />')).toBeLessThan(page.indexOf('rel="stylesheet" href="style.css"'));
    expect(page.indexOf("window.CARD_SPEC")).toBeLessThan(page.indexOf('<script src="js/boot.js">'));
    expect(embeddedSpec(page)).toEqual(parseCardSpec(demo()));
  });

  test("a letter paragraph full of markup stays data: the page gains no script and no element", () => {
    const evil = "</script><img src=x onerror=alert(1)><!-- $& $` $'";
    const spec = parseCardSpec({ ...demo(), reward: { kind: "letter", paragraphs: [evil], sign: "-" } });
    const page = injectSpec(engineHtml, spec, ORIGIN);
    expect(page.split("<script").length).toBe(engineHtml.split("<script").length + 2); // exactly the two we added: the card and the counter
    expect(page).not.toContain("<img src=x");
    expect(page).not.toContain("<!-- $&");
    expect((embeddedSpec(page) as { reward: { paragraphs: string[] } }).reward.paragraphs[0]).toBe(evil);
  });

  test("the link's picture and words are in the page, and nothing from the card is in them", () => {
    const spec = parseCardSpec({ ...demo(), recipient: { name: "Zelda", age: 7 }, message: { body: "secret words", from: "Quentin" } });
    const tags = injectSpec(engineHtml, spec, ORIGIN).match(/<meta (?:property|name)="(?:og:|twitter:|description)[^>]*>/g)!.join("\n");
    expect(tags).toContain(`property="og:image" content="${ORIGIN}/share/birthday.png"`);
    expect(tags).toContain('name="twitter:card" content="summary_large_image"');
    expect(tags).toContain("Someone made you a card you can play");
    expect(tags).not.toMatch(/zelda|secret|quentin/i);
  });

  test("fails loudly when the engine page no longer has the anchors", () => {
    expect(() => injectSpec("<html></html>", parseCardSpec(demo()), ORIGIN)).toThrow(/index\.html changed/);
  });
});

describe("isSlug", () => {
  test("accepts 22 base62 characters and nothing else", () => {
    expect(isSlug("a".repeat(22))).toBe(true);
    expect(isSlug("0Zz".repeat(7) + "9")).toBe(true);
    for (const bad of ["", "a".repeat(21), "a".repeat(23), "a".repeat(21) + "-", "../" + "a".repeat(19), "a".repeat(21) + "%", "a".repeat(21) + "\n"]) {
      expect(isSlug(bad)).toBe(false);
    }
  });
});

describe("notFoundHtml", () => {
  test("is a standalone page that links the pixel stylesheet", () => {
    expect(notFoundHtml()).toContain('href="/play/style.css"');
    expect(notFoundHtml()).toContain("404");
  });
});
