/**
 * Builds apps/web/public/play/js/vendor/mediabunny.js: the few parts of Mediabunny that write an MP4 in the game
 * (the game takes no npm imports). Run it again when the version in apps/web/package.json changes:
 *   bun scripts/vendor-mediabunny.ts
 * Mediabunny is MPL-2.0. The file keeps its licence notice and says where the source is, and the licence text
 * stands beside it (vendor/mediabunny.LICENSE.txt). We change none of its source files.
 */
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const WEB = join(ROOT, "apps/web");
const OUT = join(WEB, "public/play/js/vendor");
const entry = Bun.resolveSync("mediabunny", WEB);
let pkgDir = dirname(entry);
while (!existsSync(join(pkgDir, "package.json"))) pkgDir = dirname(pkgDir);
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as { version: string };

const NAMES = ["Output", "Mp4OutputFormat", "BufferTarget", "NullTarget", "CanvasSource", "EncodedVideoPacketSource"];
const tmp = join(import.meta.dir, "_mediabunny-entry.ts");
writeFileSync(tmp, `export { ${NAMES.join(", ")} } from ${JSON.stringify(entry.replaceAll("\\", "/"))};\n`);
try {
  const built = await Bun.build({ entrypoints: [tmp], format: "esm", target: "browser", minify: true });
  if (!built.success) throw new AggregateError(built.logs, "could not build Mediabunny");
  const banner = `/*! Mediabunny ${version}, https://github.com/Vanilagy/mediabunny, MPL-2.0, parts of it, unmodified source.
This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not
distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/ (the text is in mediabunny.LICENSE.txt).
The Source Code Form of this file is Mediabunny ${version} from npm (https://www.npmjs.com/package/mediabunny/v/${version})
and https://github.com/Vanilagy/mediabunny/tree/v${version}/src. Rebuild it with scripts/vendor-mediabunny.ts. */\n`;
  writeFileSync(join(OUT, "mediabunny.js"), banner + (await built.outputs[0]!.text()));
  copyFileSync(join(pkgDir, "LICENSE"), join(OUT, "mediabunny.LICENSE.txt"));
} finally {
  rmSync(tmp, { force: true });
}
console.log(`mediabunny ${version} -> ${join(OUT, "mediabunny.js")}`);
