import { lazy, type ComponentType } from "react";

/*
 * Code-split pages that survive a new deployment.
 *
 * After a new build is published, a tab that is still open asks for the old
 * hashed chunk file (e.g. ComparePage-BySHQbul.js), which no longer exists, and
 * the import fails with "Failed to fetch dynamically imported module".
 * Browsers cache that failed import, so retrying the same URL can't work;
 * the fix is to reload the page once so it picks up the new index.html.
 * A short guard in sessionStorage prevents reload loops (e.g. when offline);
 * after that the route's error screen offers "Try again".
 */

const RELOAD_KEY = "littlenest:chunk-reload-at";
const RELOAD_WINDOW_MS = 15_000;

export const isChunkLoadError = (e: unknown) =>
  e instanceof Error &&
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk [\w-]+ failed|ChunkLoadError/i.test(
    `${e.name}: ${e.message}`,
  );

/** Reloads the page once per 15 s. Returns false when a reload already happened (so callers show an error instead). */
export function reloadOnceForNewBuild(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* storage blocked: still try one reload */
  }
  window.location.reload();
  return true;
}

type Loader<T> = () => Promise<{ default: T }>;
const loaders: Loader<unknown>[] = [];

/** React.lazy with automatic recovery from stale or missing chunks. */
export function lazyPage<T extends ComponentType<object>>(load: Loader<T>) {
  loaders.push(load as Loader<unknown>);
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      // Never resolve while the page reloads, so React shows the loading state, not an error.
      if (isChunkLoadError(error) && reloadOnceForNewBuild()) return new Promise<{ default: T }>(() => undefined);
      throw error;
    }
  });
}

/** Warm every page's code while the browser is idle, so menu navigation is instant. */
export function prefetchPages() {
  const run = () => loaders.forEach((load) => load().catch(() => undefined));
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
  else window.setTimeout(run, 2000);
}
