// Re-records the parity goldens from the ORIGINAL repos, at their pinned commits.
//   bun run record-goldens
// It shallow-fetches each original into a scratch dir, serves it with
// scripts/serve.ts, and captures the same checkpoints parity.spec.ts replays
// against the spec-driven engine. Needs network and git; CI does not run it.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { capture, goldenName, GOLDEN_SUBDIR, STEPS, VARIANTS, VIEWPORTS, type ViewportName } from "../tests/e2e/checkpoints";

/** Bump a SHA here when the originals change on purpose, then re-record. */
const ORIGINALS = {
  site: { repo: "https://github.com/mtuntang/happy-birthday-site.git", sha: "f37466475529cc31daaf10176e8445fc5241a274", port: 4301 },
  shim: { repo: "https://github.com/mtuntang/happy-birthday-shim.git", sha: "a46641c50bc13e066e4104e801a751680b1c59ad", port: 4302 },
} as const;

const OUT = resolve(import.meta.dir, "../tests/e2e", GOLDEN_SUBDIR);

function run(cmd: string, args: string[], cwd: string) {
  return new Promise<void>((ok, fail) => {
    const p = spawn(cmd, args, { cwd, stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? ok() : fail(new Error(`${cmd} ${args.join(" ")} exited ${code}`))));
  });
}

async function fetchAt(dir: string, repo: string, sha: string) {
  mkdirSync(dir, { recursive: true });
  await run("git", ["init", "-q"], dir);
  await run("git", ["fetch", "-q", "--depth", "1", repo, sha], dir);
  await run("git", ["checkout", "-q", "FETCH_HEAD"], dir);
}

async function waitFor(url: string) {
  for (let i = 0; i < 50; i++) {
    if ((await fetch(url).catch(() => null))?.ok) return;
    await Bun.sleep(100);
  }
  throw new Error(`${url} did not come up`);
}

const scratch = process.env.GOLDEN_SCRATCH ?? mkdtempSync(join(tmpdir(), "hbm-goldens-"));
const servers: Array<ReturnType<typeof Bun.spawn>> = [];
mkdirSync(OUT, { recursive: true });

try {
  for (const v of VARIANTS) {
    const o = ORIGINALS[v.name];
    const dir = join(scratch, v.name);
    await fetchAt(dir, o.repo, o.sha);
    servers.push(Bun.spawn([process.execPath, join(import.meta.dir, "serve.ts"), dir, String(o.port)], { stdout: "ignore" }));
    await waitFor(`http://127.0.0.1:${o.port}/`);
  }

  const browser = await chromium.launch();
  try {
    for (const v of VARIANTS) {
      for (const viewport of Object.keys(VIEWPORTS) as ViewportName[]) {
        for (const step of STEPS) {
          const shot = await capture(browser, { url: `http://127.0.0.1:${ORIGINALS[v.name].port}/`, variant: v, viewport, step });
          writeFileSync(join(OUT, goldenName(v, viewport, step)), shot.png);
          console.log(`${goldenName(v, viewport, step)}  ${shot.width}x${shot.height}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  for (const s of servers) s.kill();
}

process.exit(0); // a server child must not keep the recorder alive
