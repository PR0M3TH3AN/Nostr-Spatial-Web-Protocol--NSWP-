/**
 * Seeing that a window this page opened has been closed. A closed window says nothing, so it is looked at. What it says
 * of itself is believed only of one that was seen open, and not in its first second: one that reads closed from
 * the start, at the moment it was opened too, may only be shown some other way (a browser that draws it over the world), and is still up.
 */
const LOOK_EVERY_MS = 400;
const NOT_BEFORE_MS = 1000;

/**
 * Whether the browser shows a window this page opens where the visitor is, a headset included (browser/spec.md,
 * section 4, `nswp.can("windows")`: BitBrowser draws it as a panel over the world). Found by asking, never by which
 * browser it is; a browser that doesn't say so is taken not to.
 */
export function windowsShownInVr(): boolean {
  try {
    return (globalThis as { nswp?: { can?: (name: string) => unknown } }).nswp?.can?.("windows") === true;
  } catch {
    return false;
  }
}

/** The last window that was shown for a question of the sign-in address's (signer.ts): `whenScreenGone` looks at it. */
let lastShown: { closed: boolean } | null = null;
export const askWindowShown = (win: { closed: boolean }): void => void (lastShown = win);
export const askWindow = (): { closed: boolean } | null => lastShown;

/** Tell `gone` once `win` has been closed. Returns what stops the looking. */
export function watchWindowGone(win: { readonly closed: boolean }, gone: () => void): () => void {
  const from = Date.now();
  // Looked at once as it is opened: closed before the first look below, it was open all the same.
  let seenOpen = !win.closed;
  const look = setInterval(() => {
    if (!win.closed) seenOpen = true;
    else if (seenOpen && Date.now() - from >= NOT_BEFORE_MS) {
      clearInterval(look);
      gone();
    }
  }, LOOK_EVERY_MS);
  return () => clearInterval(look);
}
