/**
 * Parts of the kit that come after the first picture: a file of their own, fetched quietly once the place stands
 * still, so that a first visit carries less and the first press on them finds them there.
 *
 *   const later = askAgain(() => import("./comment-tool.js"), import.meta.url);
 *   onceQuiet(() => later().then(use, () => {}), { frames: () => renderer.info.render.frame });
 *
 * A build that makes one file of everything (the engines' script) keeps them in it, and nothing here changes.
 */
import { starsHeld } from "./arrive.js";

/**
 * A file loaded only when it is wanted (`import()`), that can be asked for again. When one fails to arrive, Chromium,
 * Firefox and WebKit all remember it for as long as the page is open: the same address gives the same failure back,
 * with no second request. Under a new address it is fetched anew. (BitPortal's, measured there on 2026-12-22.)
 *
 * The first go is the plain `import()`. After a failure, each further go asks for the same file with `?again=2`, `3`….
 * The file that failed never ran, so there is no second copy of it, and what it imports keeps its own addresses. Where
 * a file IT imports is the one that failed, WebKit never asks for that one again within the page: so where somebody is
 * waiting, they are told that refreshing the page helps.
 *
 * `load` holds one `import()` with its address written in it, and nothing else: the build puts the file's built address
 * there, and it is read from the function's own text, as nothing else in the page knows it. `from` is the address of
 * the file asking. Where no address can be read (a bundler with a loader of its own), the plain way is asked each time.
 */
export function askAgain<T>(load: () => Promise<T>, from: string, fetchAt: (address: string) => Promise<T> = (address) => import(/* @vite-ignore */ address) as Promise<T>): () => Promise<T> {
  const written = importedAddress(String(load));
  let failed = 0;
  return async () => {
    try {
      return await (failed && written ? fetchAt(`${new URL(written, from).href}?again=${failed + 1}`) : load());
    } catch (e) {
      failed++;
      throw e;
    }
  };
}

/** The address in a function's one `import("…")`, or null. */
export const importedAddress = (text: string): string | null => /\bimport\(\s*(["'`])([^"'`]+)\1\s*\)/.exec(text)?.[2] ?? null;

export const QUIET = {
  /** How often it looks whether the place stands still, in ms. */
  lookMs: 500,
  /** The pictures drawn since the page itself had loaded, and the time it has to have been so, before anything is fetched. */
  frames: 30,
  restMs: 2000,
  /** From one part to the next, in ms: never two at once. */
  apartMs: 250,
} as const;

/** What waits for a quiet moment, one after the other. */
const quietQueue: (() => unknown)[] = [];
let quietBusy = false;
async function runQuiet(): Promise<void> {
  if (quietBusy) return;
  quietBusy = true;
  for (let next = quietQueue.shift(); next; next = quietQueue.shift()) {
    try {
      await next();
    } catch {
      /* quietly: the press on it asks again */
    }
    await new Promise((ok) => setTimeout(ok, QUIET.apartMs));
  }
  quietBusy = false;
}

/**
 * Run something once the place stands still: the page and its first files loaded, no stars up any more, in sight, and
 * drawing for a while. A page that knows better when it is ready says so with `after`. `soon`: with no rest first, for
 * what somebody would miss on the page until it has come. Returns how to call it off.
 */
export function onceQuiet(run: () => unknown, o: { frames: () => number; after?: PromiseLike<unknown>; soon?: boolean }): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") return () => {};
  let off = false;
  let ready = !o.after;
  o.after?.then(() => (ready = true), () => (ready = true));
  let since: { at: number; frame: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const look = () => {
    timer = null;
    if (off) return;
    const still = ready && document.readyState === "complete" && document.visibilityState !== "hidden" && !starsHeld();
    if (!still) since = null;
    else since ??= { at: performance.now(), frame: o.frames() };
    if (since && performance.now() - since.at >= (o.soon ? 0 : QUIET.restMs) && o.frames() - since.frame >= QUIET.frames) {
      quietQueue.push(() => (off ? undefined : run()));
      return void runQuiet();
    }
    timer = setTimeout(look, QUIET.lookMs);
  };
  timer = setTimeout(look, QUIET.lookMs);
  return () => {
    off = true;
    if (timer) clearTimeout(timer);
  };
}
