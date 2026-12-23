/**
 * A refresh of the page around a world, told to the world in its frame.
 *
 * The browser says "reload" only of the page that was reloaded. When a client that keeps a world in a frame reloads
 * itself, the frame it then makes is a new one, and to the world in it that is an arrival like any other: they stand
 * at the entrance, and the room they had joined and what they had open are gone. So the page around leaves a mark in
 * this tab just before it loads the frame (`markReloaded`), and the world takes it as its own refresh (`wasRefreshed`,
 * stay.ts).
 *
 * The mark is in the tab's own storage, which only pages of the same origin share: a link can't write it, and a world
 * on another origin never sees it. The first page of the kit's in a frame takes it away, whether it was meant for it
 * or not, so somebody who then goes elsewhere arrives there as anyone does. The page around has the browser's own
 * answer, and leaves the mark alone.
 */
export const RELOADED_KEY = "nswp:reloaded";
/** How long the mark counts: the time a frame may take to come up on a slow connection. */
export const RELOADED_SEC = 60;

type Marked = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const secondsNow = () => Math.floor(Date.now() / 1000);

/**
 * For the page around, once it knows that it was itself refreshed: the world at `path` (its `location.pathname`, on
 * this same origin) is about to be loaded again in its frame. Call it just before the frame is given its address.
 * Says whether the mark could be left.
 */
export function markReloaded(path: string, o: { storage?: Marked | null; now?: () => number } = {}): boolean {
  try {
    const storage = o.storage === undefined ? sessionStorage : o.storage;
    storage?.setItem(RELOADED_KEY, JSON.stringify({ at: (o.now ?? secondsNow)(), path }));
    return !!storage;
  } catch {
    return false;
  }
}

/** Take the mark away, and say whether it was for the page at `path`, and fresh. */
export function takeReloaded(path: string, o: { storage?: Marked | null; now?: () => number } = {}): boolean {
  try {
    const storage = o.storage === undefined ? sessionStorage : o.storage;
    const kept = storage?.getItem(RELOADED_KEY);
    if (kept == null) return false;
    storage!.removeItem(RELOADED_KEY);
    const mark = JSON.parse(kept) as { at?: unknown; path?: unknown } | null;
    return mark?.path === path && typeof mark.at === "number" && Math.abs((o.now ?? secondsNow)() - mark.at) <= RELOADED_SEC;
  } catch {
    return false;
  }
}

/** Taken once, as this page starts: everyone who asks (their place, their room, their terminals) hears the same. */
export const reloadedFromAround: boolean = typeof window !== "undefined" && typeof location !== "undefined" && window.parent !== window && takeReloaded(location.pathname);
