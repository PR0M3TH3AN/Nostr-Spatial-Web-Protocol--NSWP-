/**
 * Whether this visitor shows others what they bought (paying-for-things.md decision 14; protocol/10-identity.md, "A
 * paid thing held or worn shows its proof"). On by default. Off, their kit says neither a paid thing they hold or
 * wear nor its proof to the room, so nobody sees them holding or wearing it; they still see it on themselves. Kept on
 * this device, for every world on it.
 */
const KEY = "nswp:shows-bought";
const watchers = new Set<() => void>();
let shown: boolean | null = null;

export function showsBought(): boolean {
  if (shown !== null) return shown;
  let kept: string | null = null;
  try {
    kept = globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {
    /* nothing kept */
  }
  shown = kept !== "off";
  return shown;
}

/** Show what they bought, or stop: said to the room again at once by whoever listens (`onBoughtChange`). */
export function setShowsBought(on: boolean): void {
  showsBought();
  if (shown === on) return;
  shown = on;
  try {
    if (on) globalThis.localStorage?.removeItem(KEY);
    else globalThis.localStorage?.setItem(KEY, "off");
  } catch {
    /* a private window: for this page only */
  }
  for (const fn of [...watchers]) {
    try {
      fn();
    } catch {
      /* one listener's fault stops no other */
    }
  }
}

export function onBoughtChange(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** For tests: forget what was read, so the next look reads it afresh. */
export function forgetShowsBought(): void {
  shown = null;
}
