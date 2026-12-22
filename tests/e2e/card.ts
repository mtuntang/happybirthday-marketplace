// Opening the engine with a spec fixture.
import type { Page } from "@playwright/test";
import { openDeterministic, type Options } from "./determinism";

/**
 * The engine boots after it fetches its spec, which can finish after the page's
 * `load`. Wait until party.js, the last script, has run. This waits in real
 * time, so the paused fake clock stays where `openDeterministic` put it.
 */
export const engineReady = (page: Page) => page.waitForFunction(() => Boolean((window as any).HB?.game));

/** `spec` is a path relative to /play/, e.g. `fixtures/site.json`. */
export async function openCard(page: Page, spec: string, options?: Options) {
  await openDeterministic(page, `/play/?spec=${spec}`, options);
  await engineReady(page);
}

/** Read engine state through `HB.game.debug`. `fn` runs in the page, so it cannot see the test's variables: pass them as `arg`. */
export const debug = <T, A = undefined>(page: Page, fn: (d: any, game: any, arg: A) => T, arg?: A): Promise<T> =>
  page.evaluate(([src, a]) => (0, eval)(`(${src})`)((window as any).HB.game.debug, (window as any).HB.game, a), [fn.toString(), arg] as const) as Promise<T>;

/** A click at world pixel (x, y), through the real canvas, so tap boxes and the layout count. */
export async function clickWorld(page: Page, x: number, y: number) {
  const p = await page.evaluate(([wx, wy]) => {
    const c = document.getElementById("stage") as HTMLCanvasElement;
    const r = c.getBoundingClientRect();
    const sky = c.height - 120; // the world is 120 px tall; a tall screen adds sky above it
    return { x: r.left + (wx / c.width) * r.width, y: r.top + ((wy + sky) / c.height) * r.height, touch: navigator.maxTouchPoints > 0 };
  }, [x, y]);
  if (p.touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}
