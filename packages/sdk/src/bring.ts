/**
 * What an owner brings from their home to a world they are building
 * (browser/bridge.md, "A world of your own"): leave to open terminals on
 * their computer from inside the world.
 *
 * It arrives in the address, after `#`, and is taken off at once. It is kept
 * for the tab, so a refresh doesn't lose it, and nowhere else. This file is
 * the small part: is there anything, and is it good. The terminals
 * themselves are in `nswp-sdk/terminal`, fetched only when there is.
 *
 * A world gets this only from its owner's own home, only if they named this
 * world there, and their computer honours it only if it was started naming
 * this world too. Nothing a visitor to the world does can bring it about.
 */
import { readBrought, type Brought } from "@nswp/core";
import { leavingOnPurpose } from "./leaving.js";

export type { Brought } from "@nswp/core";

const PARAM = "nswp-bring";
const KEPT = "nswp:brought";

function tab(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

/** Whether there is anything to take: in the address, or kept for this tab. Cheap, and reads nothing. */
export function somethingBrought(): boolean {
  try {
    return new URLSearchParams(location.hash.replace(/^#/, "")).has(PARAM) || !!tab()?.getItem(KEPT);
  } catch {
    return false;
  }
}

/**
 * Take what was brought. From the address if it is there, which is then
 * cleaned; otherwise what this tab kept. Null when there is nothing, or it
 * isn't for this world, or it has run out. `fresh` says it came in the
 * address just now, on an arrival and not a refresh.
 */
export function takeBrought(now = Math.floor(Date.now() / 1000)): (Brought & { fresh: boolean }) | null {
  const store = tab();
  let text: string | null = null;
  let fresh = false;
  try {
    const params = new URLSearchParams(location.hash.replace(/^#/, ""));
    text = params.get(PARAM);
    if (text !== null) {
      fresh = true;
      params.delete(PARAM);
      const rest = params.toString();
      // Out of the address at once: it holds a key, and an address gets copied and shared.
      history.replaceState(history.state, "", `${location.pathname}${location.search}${rest ? `#${rest}` : ""}`);
    }
  } catch {
    /* no address to read */
  }
  text ??= store?.getItem(KEPT) ?? null;
  if (text === null) return null;
  const brought = readBrought(text, location.origin, now);
  if (!brought) {
    store?.removeItem(KEPT);
    return null;
  }
  try {
    store?.setItem(KEPT, text);
  } catch {
    /* it lasts until the next refresh, then */
  }
  return { ...brought, immersive: fresh && brought.immersive, fresh };
}

/**
 * A world that is already open may be handed something in its address: its
 * owner going there again from their home, in the same tab. Then nothing
 * loads, and the page has to notice. This takes it out of the address and
 * starts the page again, so it is never left sitting where it can be copied.
 * Call once.
 */
export function watchBrought(): void {
  addEventListener("hashchange", () => {
    try {
      if (!new URLSearchParams(location.hash.replace(/^#/, "")).has(PARAM)) return;
    } catch {
      return;
    }
    takeBrought();
    leavingOnPurpose();
    location.reload();
  });
}

/** Let go of it: the owner is done here. */
export function dropBrought(): void {
  tab()?.removeItem(KEPT);
}
