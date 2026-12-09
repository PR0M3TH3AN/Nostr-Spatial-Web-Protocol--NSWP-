/**
 * The visitor's own look in every world (protocol/11-the-visitors-console.md, "A world's skin"; D2 of
 * docs/plans/worlds-skin-their-ui.md): every world's console drawn in their client's own look, whatever skin or
 * colours the world has. For a visitor who reads one look better than another. Off unless they choose it. Turning it
 * on goes with them, as their other settings do, and a link or a client may turn it on for them; nothing turns it off
 * but their own press, as with keeping files to their own hosts (file-hosts.ts).
 */
import { arrivedSettings, reportSettings } from "../settings.js";

const KEY = "nswp:own-look";
const watchers = new Set<() => void>();
let on: boolean | null = null;

const keep = (yes: boolean): void => {
  try {
    if (yes) globalThis.localStorage?.setItem(KEY, "on");
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* a private window: for this page only */
  }
};

/** Whether this visitor draws every world's console in their client's own look. */
export function ownLookOn(): boolean {
  if (on !== null) return on;
  const came = arrivedSettings().ownLook;
  let kept: string | null = null;
  try {
    kept = globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {
    /* nothing kept */
  }
  on = came === true || kept === "on";
  if (came === true) keep(true);
  reportSettings(
    "own-look",
    () => (ownLookOn() ? { ownLook: true } : {}),
    (now) => void (now.ownLook === true && on !== true && setOwnLook(true)),
  );
  return on;
}

/** Draw every world's console in the client's own look, or in each world's skin again. */
export function setOwnLook(yes: boolean): void {
  const was = ownLookOn();
  on = yes;
  keep(yes);
  if (was !== yes) for (const fn of watchers) fn();
}

/** Be told when it changes. Returns how to stop. */
export function onOwnLookChange(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** For tests: forget it. */
export function resetOwnLook(): void {
  on = null;
  watchers.clear();
}
