// Whom the keyboard belongs to while a list (<select>) has it. A list worked with the mouse or a finger is done once something is
// chosen: it lets go, so that Ctrl+Z and the tools' keys work at once. One worked with the keyboard keeps its arrows and letters,
// also when the panel is drawn anew. Ctrl+Z is no list's key in either.

/** The lists that somebody opened with the mouse or a finger, for as long as they have the keyboard. */
const pressed = new WeakSet<object>();
/** What a list itself does something with, open or shut. */
const own = /^(Arrow|Home|End|Page|Enter|NumpadEnter|Space|Tab|Escape)/;

/** Every list of the Forge gets this once, when it is made. */
export function letGo<L extends HTMLSelectElement>(list: L): L {
  list.addEventListener("pointerdown", () => { pressed.add(list); });
  list.addEventListener("blur", () => { pressed.delete(list); });
  // Before the list's own `onchange`, which may draw the panel anew.
  list.addEventListener("change", () => { if (pressed.has(list)) list.blur(); }, true);
  return list;
}

/** The row that gets the keyboard back when its panel is drawn anew. */
export function keepsKeys(at: Element | null): string | undefined {
  return at && !pressed.has(at) ? (at as HTMLElement).dataset.id : undefined;
}

/** Undefined: this browser can't tell. */
function open(list: Element): boolean | undefined {
  try { return list.matches(":open"); } catch { return; }
}
/** Whether a key is meant for the field, list or text that it was pressed in, and not for the Forge's tools. */
export function forField(e: KeyboardEvent): boolean {
  const at = e.composedPath()[0];
  if (!(at instanceof HTMLElement)) return false;
  if (!at.matches("select")) return at.isContentEditable || !!at.closest("textarea,input,[role=textbox]");
  const shown = open(at);
  if (own.test(e.code) || shown) return true;
  if (e.ctrlKey || e.metaKey) return false;
  // Letters look for a choice in an open list. Where nobody can tell whether it is open, they stay its own.
  if (shown === undefined) return true;
  // Opened by hand and shut again with the same choice, which no event tells.
  if (pressed.has(at)) { at.blur(); return false; }
  return true;
}
