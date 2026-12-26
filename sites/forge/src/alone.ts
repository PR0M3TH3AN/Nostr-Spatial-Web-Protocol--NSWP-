import type { Controls } from "nswp-sdk/three";

/**
 * A drawing that nothing took: not the account, not this device, not even the tab (tab-shelf.ts), and its account has gone.
 * It is in this page's memory only, so the page doesn't begin anew. Nobody sees it or reaches it: the Forge closes (`Forge.away`),
 * and one card stands there. It says neither whose the drawing is, nor what. Its account gets it back; another one never does.
 */
export const ALONE = {
  waits: "This drawing isn't saved anywhere yet. Sign in as you were and it's back.",
  gone: "It's gone for good then.",
  signIn: "Sign in",
  leave: "Leave it",
  keep: "Keep it",
} as const;
export interface Alone {
  /** Leave it was pressed once. */
  sure: boolean;
  signIn(): void;
  leave(): void;
  keep(): void;
}
/** What the card says now, and its buttons, the bright one first. */
export const aloneSays = (a: Alone) => a.sure
  ? { words: ALONE.gone, presses: [["fg-alone-keep", ALONE.keep, () => a.keep()], ["fg-alone-leave", ALONE.leave, () => a.leave()]] as const }
  : { words: ALONE.waits, presses: [["fg-alone-in", ALONE.signIn, () => a.signIn()], ["fg-alone-leave", ALONE.leave, () => a.leave()]] as const };

const ours = /^fg-alone(-|$)/, rooms = new Set(["forge", "my-worlds", "world-settings", "game"]), done = new WeakSet<object>();
type Row = { id: string; section?: string; hidden?: () => boolean };
/** This row steps aside while `away`. */
export function shutRow<T extends Row>(a: T, away: () => boolean): T {
  if (!a?.id || ours.test(a.id) || done.has(a)) return a;
  const own = a.hidden;
  a.hidden = function (this: T) { return away() || !!own?.call(this); };
  done.add(a);
  return a;
}
/** Everything the Forge puts in the menu from now on does so. What is the visitor's own (signing in, travel, sound) stays. */
export function shutRows(controls: Pick<Controls, "add">, away: () => boolean): void {
  const add = controls.add.bind(controls);
  controls.add = (...rows) => add(...rows.map((a) => (rooms.has(a.section ?? "") ? shutRow(a, away) : a)));
}

/** On a screen: over all of the Forge, under BitPortal's own menu, which signs in. */
export function aloneCard(a: Alone): { draw(): void; close(): void } {
  const cover = document.createElement("div"), card = document.createElement("section"), text = document.createElement("p"), presses = document.createElement("div"), style = document.createElement("style");
  cover.id = "forge-alone";
  style.textContent = `
    #forge-alone{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:16px;background:#383838;color:#fafafa;color-scheme:dark;font:15px/1.5 system-ui,sans-serif}
    #forge-alone section{box-sizing:border-box;width:min(380px,100%);padding:22px;border:1px solid #ffffff20;border-radius:14px;background:#212121}
    #forge-alone p{margin:0 0 18px;text-wrap:pretty}
    #forge-alone section div{display:flex;gap:10px}
    #forge-alone button{flex:1;min-height:44px;border:0;border-radius:7px;padding:10px 12px;cursor:pointer;font:600 14px system-ui;background:#383838;color:#fff}
    #forge-alone button:first-child{background:#eee;color:#161616}
    #forge-alone :focus-visible{outline:2px solid #fff;outline-offset:3px}`;
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-labelledby", (text.id = "forge-alone-words"));
  card.append(text, presses);
  cover.append(style, card);
  // The Forge's own panels lie under it: the keyboard doesn't reach them either.
  const under = [...document.querySelectorAll<HTMLElement>("aside[aria-label^='Forge'],aside[aria-label='Game HUD']")].filter((e) => !e.inert);
  for (const e of under) e.inert = true;
  const draw = () => {
    const now = aloneSays(a);
    text.textContent = now.words;
    presses.replaceChildren(...now.presses.map(([, words, act]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = words;
      b.onclick = act;
      return b;
    }));
    presses.querySelector("button")?.focus();
  };
  document.body.append(cover);
  draw();
  return { draw, close() { cover.remove(); for (const e of under) e.inert = false; } };
}
