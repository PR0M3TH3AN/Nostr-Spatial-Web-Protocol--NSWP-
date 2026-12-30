/**
 * The key on the corner of the menu's button, while the page holds the mouse.
 *
 * Moving the intense way at a desk the pointer is the view's, so nothing can be pressed and no hint comes up on hover: the
 * button itself then says which key it is, as the bar's keys do (BitPortal's session, 2026-12-28: once the first line was
 * gone, nothing on the page named the menu's key).
 */
import type { UiView } from "./model.js";

/** What brings the menu up from where they are. "" where nothing need be said: the pointer is free, or the menu is up already. */
export function menuKeySaid(view: Pick<UiView, "keys" | "world">, now: { mouse: boolean; open: boolean; up: boolean }): { menu: string; quiet: string } {
  if (!now.mouse || now.open) return { menu: "", quiet: "" };
  // The mark in the corner is brought up by the summons, whatever the world has done with the other keys.
  const quiet = "~";
  if (view.keys.menu) return { menu: view.keys.menu.toUpperCase(), quiet };
  // A game with a pause screen of its own has Escape for that.
  return { menu: !view.world?.toggle ? "Esc" : now.up ? "" : "~", quiet };
}

/** Whether this page holds the mouse: no pointer of theirs is on it. */
export const pageHoldsMouse = (): boolean => typeof document !== "undefined" && !!document.pointerLockElement;
