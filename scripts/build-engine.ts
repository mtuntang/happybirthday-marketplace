import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BUNDLES, preloadTags } from "../apps/web/lib/engine";

const PUBLIC = join(import.meta.dir, "../apps/web/public");
const PLAY = join(PUBLIC, "play");
const ENGINE = join(PUBLIC, "engine");
const LOADED_ON_DEMAND = ["js/gif.js", "js/video.js"];

async function minify(file: string): Promise<string> {
  const built = await Bun.build({
    entrypoints: [join(PLAY, file)],
    minify: true,
    format: LOADED_ON_DEMAND.includes(file) ? "esm" : "iife",
    external: LOADED_ON_DEMAND.map((name) => `./${name.slice("js/".length)}`),
  });
  if (!built.success) throw new AggregateError(built.logs, `could not minify ${file}`);
  return built.outputs[0]!.text();
}

const scripts = (readdirSync(join(PLAY, "js"), { recursive: true }) as string[])
  .map((name) => `js/${name.replaceAll("\\", "/")}`)
  .filter((name) => name.endsWith(".js") && !name.startsWith("js/vendor/"))
  .sort();
const page = readFileSync(join(PLAY, "index.html"), "utf8");
const STYLE = '<link rel="stylesheet" href="style.css" />';
if (!page.includes("<head>") || !page.includes(STYLE)) throw new Error("public/play/index.html changed: the build needs <head> and the stylesheet link");

const files = new Map<string, string | Buffer>();
const bundled = new Set(Object.values(BUNDLES).flat().map((name) => `js/${name}.js`));
for (const name of scripts) if (!bundled.has(name)) files.set(name, await minify(name));
for (const [bundle, parts] of Object.entries(BUNDLES)) files.set(bundle, (await Promise.all(parts.map((part) => minify(`js/${part}.js`)))).join(";\n"));
const css = readFileSync(join(PLAY, "style.css"), "utf8");
files.set("style.css", css);
for (const dir of ["fonts", "emoji"]) for (const name of readdirSync(join(PLAY, dir))) files.set(`${dir}/${name}`, readFileSync(join(PLAY, dir, name)));

const digest = createHash("sha256").update(page);
for (const [name, content] of files) digest.update(name).update(content);
const version = digest.digest("hex").slice(0, 12);
files.set("index.html", page
  .replace("<head>", () => `<head>\n  <base href="/engine/${version}/" />`)
  .replace(STYLE, () => `<style>\n${css}</style>\n  <script>(window.HB ||= {}).bundled = true;</script>\n  ${preloadTags(Object.keys(BUNDLES))}`));

rmSync(ENGINE, { recursive: true, force: true });
for (const [name, content] of files) {
  const target = join(ENGINE, version, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}
console.log(`engine ${version}: ${files.size} files`);
