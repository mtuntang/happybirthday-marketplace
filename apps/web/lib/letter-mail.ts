// Every email that is about a card looks like the letter in the game (`.reward-letter` in play/style.css): cream paper, pink ruled
// lines, a rose first line and a mauve name at the end. Mail apps drop most CSS, so this is tables and inline styles.
// Apple Mail loads the pixel font. Gmail and Outlook block every web font and show Courier, so the big words are a picture.
// Over them is the scene of the card: a GIF of the real game (`bun run share-pictures`). A mail app that does not play GIFs shows its first frame.
import type { CardSpec } from "@hbm/spec";

export type LetterMail = {
  /** Which words go on the title bar. */
  picture: "ready" | "opened" | "thanks";
  /** The card the mail is about: the scene is drawn from these three. A card's own spec fits. */
  card: Pick<CardSpec, "occasion" | "scenery" | "character">;
  /** What the title bar says, for a mail app that hides pictures. */
  alt: string;
  /** What the scene shows, for a mail app that hides pictures. */
  sceneAlt: string;
  /** Plain text, escaped here. The first line is the rose one. */
  lines: [string, ...string[]];
  button: { label: string; url: string };
  sign: string;
  /** Why they got this email, in small print. */
  why: string;
};

const C = { ink: "#241c3a", cream: "#fff9eb", rose: "#b3235e", mauve: "#654573", butter: "#ffda52", sky: "#9ca1ff" };
const FONT = "'Press Start 2P','Courier New',Courier,monospace";
const ROW = 28; // one ruled line, as in the game

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function letterMail(mail: LetterMail, origin: string): { html: string; text: string } {
  const p = (text: string, style: string) => `<p style="margin:0 0 ${ROW}px;font:bold 16px/${ROW}px ${FONT};${style}">${esc(text)}</p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light only">
<style>@font-face{font-family:'Press Start 2P';src:url('${origin}/play/fonts/press-start-2p-latin-400-normal.woff2') format('woff2');size-adjust:70%}</style></head>
<body style="margin:0;background:${C.sky}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.sky}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;border:4px solid ${C.ink}">
<tr><td bgcolor="${C.ink}" style="background:${C.ink};line-height:0;font-size:0"><img src="${origin}/mail/title-${mail.picture}.png" width="480" alt="${esc(mail.alt)}" style="display:block;width:100%;height:auto;font:bold 20px/40px ${FONT};color:${C.butter}"></td></tr>
<tr><td style="border-bottom:4px solid ${C.ink};line-height:0;font-size:0"><img src="${origin}/mail/${mail.card.occasion}-${mail.card.scenery}-${mail.card.character}.gif" width="480" alt="${esc(mail.sceneAlt)}" style="display:block;width:100%;height:auto;font:bold 16px/30px ${FONT};color:${C.ink};background:${C.butter}"></td></tr>
<tr><td bgcolor="${C.cream}" background="${origin}/mail/lines.png" style="background:${C.cream} url('${origin}/mail/lines.png');padding:${ROW}px 24px 0">
${mail.lines.map((line, i) => p(line, `color:${i ? C.ink : C.rose}`)).join("\n")}
${p(mail.sign, `color:${C.mauve};text-align:right`)}
</td></tr>
<tr><td align="center" bgcolor="${C.cream}" style="padding:20px 24px 28px"><a href="${esc(mail.button.url)}" style="display:inline-block;background:${C.butter};border:4px solid ${C.ink};padding:10px 18px;font:bold 16px/24px ${FONT};color:${C.ink};text-decoration:none">${esc(mail.button.label)}</a></td></tr>
</table>
<p style="max-width:480px;margin:16px auto 0;font:13px/20px ${FONT};color:${C.ink}">${esc(mail.why)}</p>
</td></tr></table></body></html>`;
  const text = [...mail.lines, `${mail.button.label}:\n${mail.button.url}`, mail.sign, mail.why].join("\n\n");
  return { html, text };
}
