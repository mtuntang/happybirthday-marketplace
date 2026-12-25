import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const WEB = join(import.meta.dir, "..");
const transpiler = new Bun.Transpiler({ loader: "tsx" });
const read = (file: string) => readFileSync(file, "utf8");

function codeReachedFrom(entries: string[]): Set<string> {
  const reached = new Set<string>();
  const queue = [...entries];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (reached.has(file)) continue;
    reached.add(file);
    for (const { path } of transpiler.scanImports(read(file))) {
      if (!path.startsWith(".")) continue;
      const target = Bun.resolveSync(path, dirname(file));
      if (/\.tsx?$/.test(target)) queue.push(target);
    }
  }
  return reached;
}

const pricing = (files: Iterable<string>) => [...files].filter((file) => /\bpriceFor\b/.test(transpiler.transformSync(read(file))));

const sources = [...new Bun.Glob("{app,components,lib}/**/*.{ts,tsx}").scanSync({ cwd: WEB, absolute: true })];
const clientEntries = sources.filter((file) => /^\s*["']use client["']/.test(read(file)));

test("no code that runs in the buyer's browser works out the price", () => {
  expect(clientEntries.length).toBeGreaterThan(0);
  expect(pricing(codeReachedFrom(clientEntries))).toEqual([]);
});

test("the server pages do work out the price, so the check above can see it", () => {
  for (const page of ["app/page.tsx", "app/design/page.tsx"]) expect(pricing([join(WEB, page)]), page).toHaveLength(1);
});
