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
