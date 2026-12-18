/**
 * Noticing that the world a visitor is in has been updated since they opened it.
 *
 * A browser that asks before using a kept copy (core/fresh.ts) gets the latest
 * world every time a page is loaded. It does nothing for a page that is
 * already open: a tab left for an hour, or one a browser brought back whole
 * when the visitor pressed Back, goes on running what it loaded. So the page
 * asks, itself: has what I was made from changed?
 *
 * A marked build compares the running page with a tiny same-origin file.
 * Legacy sites fall back to validators on their page and main script.
 *
 * What it does about it is as gentle as it can be. A visitor coming back to
 * the tab, who isn't in the middle of anything, is given the latest there and
 * then: the page loads again, and puts them back where they stood. Anyone
 * else (in a room, in a headset, writing something) is told, and reloads when
 * they choose.
 *
 *   const fresh = watchFresh({ busy: () => inARoom(), onStale: () => controls.say("…") });
 *   // fresh.stale, fresh.reload()
 */
import { LOCAL_BUILD_PATH, onLocalHost } from "@nswp/core";
import { leavingOnPurpose } from "./leaving.js";

export interface Fresh {
  /** The site has been updated since this page was loaded. */
  readonly stale: boolean;
  /**
   * Ask now. `returning` is true when the visitor has just come back to the page (it became visible, or a browser
   * brought it back from memory): then, if it is stale and they aren't busy, it is loaded again at once.
   * Resolves to whether it is stale.
   */
  check(returning?: boolean): Promise<boolean>;
  /** Load the page again, for the latest. */
  reload(): void;
  stop(): void;
}

export interface FreshOptions {
  running?: string | null;
  /** The mark of what this page was made from, or null if the host gives none. Left out: the page's and its script's own. */
  stamp?: () => Promise<string | null>;
  /** Whether the visitor is in the middle of something a reload would break: in a room, in a headset, writing. */
  busy?: () => boolean;
  /** The site was updated and the page wasn't loaded again: say so. Called once. */
  onStale?: () => void;
  /** Load the page again. Left out: `location.reload()`. */
  reload?: () => void;
  /** The time now, in milliseconds. For tests. */
  now?: () => number;
  /** For tests: watch nothing by itself, and wait to be asked. */
  manual?: boolean;
  /**
   * Word of a new build, from whoever has it: calls `fn` each time, and returns what stops it. Left out: on a page
   * on a local host, its development server's (`localBuilds`); everywhere else, none.
   */
  builds?: (fn: () => void) => () => void;
}

/**
 * A development server's word of each new build of this site (`LOCAL_BUILD_PATH`; scripts/serve-local.mjs), for a
 * page on a local host. A server without it answers with nothing, and nothing more is asked. A deployed site never.
 */
export function localBuilds(fn: () => void): () => void {
  if (!onLocalHost() || typeof EventSource !== "function") return () => {};
  let heard: EventSource;
  try {
    heard = new EventSource(LOCAL_BUILD_PATH);
  } catch {
    return () => {};
  }
  heard.addEventListener("built", fn);
  return () => heard.close();
}

/**
 * Load the page again, having first asked for it afresh. A plain reload asks the site whether the page has
 * changed, and where its HTML hasn't, the browser goes on with the copy it kept and the headers that copy came
 * with: the page's content rules among them, however they have changed since. Asking for the page outright
 * replaces that copy, headers and all, so the page that then loads is under the rules its site sends today.
 * (Every page is also marked so that it changes with its rules, core `stampPage`: this is for a page that isn't.)
 */
export async function reloadAfresh(ready: () => boolean = () => true, prepare?: () => Promise<boolean>): Promise<boolean> {
  const url = location.href;
  try {
    const response = await fetch(url, { cache: "reload", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return false;
    await response.arrayBuffer();
    if (!ready() || (prepare && !await prepare()) || !ready() || location.href !== url) return false;
    leavingOnPurpose();
    location.reload();
    return true;
  } catch {
    return false;
  }
}

const valid = (v: unknown): string | null => typeof v === "string" && /^[a-f0-9]{32}$/.test(v) ? v : null;
export const runningBuild = () => typeof document === "undefined" || !document.querySelector ? null : valid(document.querySelector<HTMLMetaElement>('meta[name="nswp-build"]')?.content);

async function siteBuild(): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch("/nswp-build.json", { cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(4000) });
      if (r.ok) return valid((await r.json())?.build);
      if (r.status < 500) break;
    } catch { /* transient failure, retry once */ }
  }
  return null;
}

/** No more often than this, however often they come and go. */
const LEAST_MS = 30_000;
/** While the page is in front of them, this often. */
const EVERY_MS = 60_000;

/** The mark a host puts on a file, asked for the way a browser asks about a copy it kept. Null if it gives none. */
async function markOf(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000), cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return null;
    const mark = res.headers.get("etag") ?? res.headers.get("last-modified");
    return mark ? `${mark}` : null;
  } catch {
    return null;
  }
}

/** The page's own mark, and its first script's: either changing means the world did. */
async function pageStamp(): Promise<string | null> {
  const page = `${location.origin}${location.pathname}`;
  const script = (document.querySelector<HTMLScriptElement>('script[type="module"][src]') ?? document.querySelector<HTMLScriptElement>('script[src]'))?.src ?? "";
  const marks = await Promise.all([markOf(page), script && new URL(script).origin === location.origin ? markOf(script) : null]);
  // Both, or it is no answer: half an answer would call a world updated when a request merely failed.
  return marks.every((m) => m !== null) || (!script && marks[0]) ? marks.join("|") : null;
}

export function watchFresh(o: FreshOptions = {}): Fresh {
  const running = o.running ?? (o.stamp ? null : runningBuild());
  const stamp = o.stamp ?? (running ? siteBuild : pageStamp);
  const now = o.now ?? (() => Date.now());
  const reload = o.reload ?? (() => { void reloadAfresh(() => !stopped && !o.busy?.()); });
  let first: string | null | undefined = running ?? undefined;
  let stale = false;
  let told = false;
  let asked = -Infinity;
  let asking: Promise<boolean> | null = null;
  let stopped = false;

  const check = (returning = false): Promise<boolean> => {
    if (stopped) return Promise.resolve(stale);
    if (stale) {
      // Known already. Coming back to it with nothing in hand is the moment to take the latest.
      if (returning && !o.busy?.()) reload();
      return Promise.resolve(true);
    }
    if (asking) return asking;
    if (now() - asked < LEAST_MS && first !== undefined) return Promise.resolve(false);
    asked = now();
    asking = stamp()
      .catch(() => null)
      .then((mark) => {
        asking = null;
        if (stopped) return stale;
        if (first == null) {
          first = mark;
          return false;
        }
        // No mark then or now is no answer, not a change.
        if (mark === null || mark === first) return false;
        stale = true;
        if (returning && !o.busy?.()) reload();
        else if (!told) {
          told = true;
          o.onStale?.();
        }
        return true;
      });
    return asking;
  };

  /**
   * A new build, said by the development server: there is no mark to compare (it sends none), so it is the latest
   * outright. Someone who isn't busy is given it at once, and put back where they stood (stay.ts); anyone else is
   * told, as for any update.
   */
  const built = () => {
    if (stopped) return;
    stale = true;
    if (!o.busy?.()) return reload();
    if (!told) {
      told = true;
      o.onStale?.();
    }
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") void check(true);
  };
  const onShow = (e: PageTransitionEvent) => {
    // Brought back from memory by Back or Forward: it may be hours old.
    if (e.persisted) void check(true);
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  const unhear = o.builds ? o.builds(built) : !o.manual ? localBuilds(built) : () => {};
  if (!o.manual && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisible);
    addEventListener("pageshow", onShow);
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void check(false);
    }, EVERY_MS);
    void check(false);
  }
  return {
    get stale() {
      return stale;
    },
    check,
    reload,
    stop() {
      stopped = true;
      unhear();
      clearInterval(timer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisible);
        removeEventListener("pageshow", onShow);
      }
    },
  };
}
