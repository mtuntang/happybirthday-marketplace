import { CATALOG } from "@hbm/spec";
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { letterMail, type LetterMail } from "../lib/letter-mail";

const ORIGIN = "https://cards.example";
const mail: LetterMail = {
  picture: "opened",
  card: { occasion: "birthday", scenery: "moon", character: "cat" },
  alt: "Card opened!",
  sceneAlt: "A cat on the moon at a birthday party",
  lines: ["Sam opened your card!", "The party has started."],
  button: { label: "See the card", url: `${ORIGIN}/c/abc` },
  sign: "- Pixel Party",
  why: "You bought this card.",
};

test("the mail has every word and the link, as HTML and as plain text", () => {
  const { html, text } = letterMail(mail, ORIGIN);
  for (const words of [...mail.lines, mail.button.label, mail.button.url, mail.sign, mail.why]) {
    expect(html).toContain(words);
    expect(text).toContain(words);
  }
});

test("the title bar sits above the scene of the card, each with its own words", () => {
  const { html } = letterMail(mail, ORIGIN);
  const bar = html.indexOf(`${ORIGIN}/mail/title-opened.png`), scene = html.indexOf(`${ORIGIN}/mail/birthday-moon-cat.gif`);
  expect(bar).toBeGreaterThan(0);
  expect(scene).toBeGreaterThan(bar);
  expect(html).toContain(`alt="${mail.alt}"`);
  expect(html).toContain(`alt="${mail.sceneAlt}"`);
});

test("markup in a name or a note stays text", () => {
  const nasty = `<img src=x onerror=alert(1)> "&'`;
  const { html, text } = letterMail({ ...mail, lines: [nasty, nasty], sign: nasty, alt: nasty, sceneAlt: nasty }, ORIGIN);
  expect(html.match(/<img/g)).toHaveLength(2); // ours
  expect(html).not.toContain("onerror=alert(1)>");
  expect(text).toContain(nasty);
});

test("every scene of the catalog has a GIF that repeats forever, every title bar a picture, and the lined paper is there", () => {
  const at = (file: string) => join(import.meta.dir, "../public/mail", file);
  const scenes = CATALOG.occasion.flatMap((o) => CATALOG.scenery.flatMap((s) => CATALOG.character.map((c) => `${o.id}-${s.id}-${c.id}.gif`)));
  const odd = scenes.filter((file) => {
    if (!existsSync(at(file))) return true;
    const gif = readFileSync(at(file));
    const block = gif.indexOf("NETSCAPE2.0"); // then two bytes, then how often to repeat: 0 is forever
    return gif.readUInt16LE(6) !== 960 || gif.readUInt16LE(8) !== 504 || block < 0 || gif.readUInt16LE(block + 13) !== 0;
  });
  const bars = ["ready", "opened", "thanks"].map((kind) => `title-${kind}.png`).filter((file) => !existsSync(at(file)) || readFileSync(at(file)).readUInt32BE(16) !== 960);
  expect([...odd, ...bars], "run `bun run share-pictures` and commit the result").toEqual([]);
  expect(existsSync(at("lines.png"))).toBe(true);
});
