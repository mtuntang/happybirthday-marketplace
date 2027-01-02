import { PACK_DIRS, type CardSpec, type PackKind } from "@hbm/spec";

export const ENGINE_BASE = process.env.ENGINE_BASE ?? "/play/";

export const BUNDLES = { "js/before-packs.js": ["sprites", "font"], "js/after-packs.js": ["packs", "audio", "lock", "print", "same", "ui", "party"] };

export const scriptsFor = (picks: Pick<CardSpec, PackKind>): string[] =>
  ENGINE_BASE === "/play/" ? [] : ["js/boot.js", ...Object.keys(BUNDLES), ...packScripts(picks)].map((src) => ENGINE_BASE + src);

export const packScripts = (spec: Pick<CardSpec, PackKind>): string[] => [
  ...(Object.keys(PACK_DIRS) as PackKind[]).map((kind) => `js/packs/${PACK_DIRS[kind]}/${spec[kind]}.js`),
  `js/packs/moments/${spec.occasion}-${spec.scenery}-${spec.character}.js`,
];

export const preloadTags = (scripts: string[]): string => scripts.map((src) => `<link rel="preload" as="script" href="${src}" />`).join("\n  ");
