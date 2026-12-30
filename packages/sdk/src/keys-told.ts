/**
 * A browser that draws a window of its own beside a world, with a keyboard of its own, hears when the kit's keys are up
 * in a headset and when they are gone, so that two keyboards never stand side by side: `nswp.keys(true)` and
 * `nswp.keys(false)`, where `nswp.can("keys")`. It is a hint and nothing else: no answer is read, nothing about what is
 * written is said, and a browser that doesn't offer it is never called.
 */
type Told = { can?: (name: string) => unknown; keys?: (up: boolean) => unknown };

/** The keyboards that are up: a page can have two, its menu's and a tool's. */
const up = new Set<object>();
let told: boolean | null = null;

function tell(on: boolean): void {
  told = on;
  try {
    const browser = (globalThis as { nswp?: Told }).nswp;
    if (browser?.can?.("keys") === true) browser.keys?.(on);
  } catch {
    /* it is only a hint */
  }
}

/** This keyboard's keys are in sight in a headset, or aren't. Said on as it changes, so it may be called every frame. */
export function keysAreUp(whose: object, on: boolean): void {
  if (on === up.has(whose)) return;
  if (on) up.add(whose);
  else up.delete(whose);
  const now = up.size > 0;
  if (now !== (told ?? false)) tell(now);
}

/** The page is back from sleep, or the headset on a head again: how it stands is said once more, as the browser may have forgotten. */
export function keysToldAgain(): void {
  if (told !== null) tell(up.size > 0);
}
