/**
 * What stayed at a world's old address when it moved (`@nswp/core`, carry.ts): said once, at the new address, in a
 * line about the things and not how. A visitor's own music and pictures are files on their device, far bigger than a
 * carry can take: they choose them again. Anything that didn't fit is named the same way.
 */
import { CARRIED_KEY, stayedWords } from "@nswp/core";

/** How long after the world's controls are up the line is said: once the view is there to say it in. */
export const CARRIED_SAY_MS = 1500;

/** The words for what stayed behind, the first time they're asked for on this address; null after, or where nothing did. */
export function whatStayed(storage: Pick<Storage, "getItem" | "setItem"> | null | undefined = globalThis.localStorage): string | null {
  try {
    const kept = JSON.parse(storage?.getItem(CARRIED_KEY) ?? "null") as { left?: unknown; told?: unknown } | null;
    if (!kept || typeof kept !== "object" || kept.told || !Array.isArray(kept.left)) return null;
    const words = stayedWords(kept.left.filter((x): x is string => typeof x === "string"));
    storage?.setItem(CARRIED_KEY, JSON.stringify({ ...kept, told: true }));
    return words;
  } catch {
    // A private window, or storage turned off: nothing was carried here.
    return null;
  }
}

/** Say what stayed behind, once, a moment after a world's controls are up. */
export function sayWhatStayed(controls: { say(text: string): void }, storage?: Pick<Storage, "getItem" | "setItem"> | null): void {
  const words = whatStayed(storage === undefined ? globalThis.localStorage : storage);
  if (words) setTimeout(() => controls.say(words), CARRIED_SAY_MS);
}
