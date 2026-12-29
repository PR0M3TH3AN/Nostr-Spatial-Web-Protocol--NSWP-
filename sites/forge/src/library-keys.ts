/** A flat panel over the level that has the keyboard to itself while it is open. */
export type KeyPanel = {
  close(): void;
  /** Whether this press was in the panel. */
  has(e: KeyboardEvent): boolean;
  /** Tab goes round inside it. True where the panel moved the focus itself. */
  tab(back: boolean, inside: boolean): boolean;
};
let panel: KeyPanel | undefined;
export const keysGoTo = (next?: KeyPanel) => { panel = next; };

// Put on as this file is read, before the level puts on its own: so this one hears each key first, and the crouch, the tools and the
// menu hear nothing of it. Typing in the search field goes on, and a key that is let go is still heard, so nobody keeps on walking.
if (typeof addEventListener === "function") addEventListener("keydown", (e) => {
  if (!panel) return;
  e.stopImmediatePropagation();
  if (e.isComposing) return;
  const inside = panel.has(e);
  if (e.key === "Escape") { e.preventDefault(); panel.close(); }
  else if (e.key === "Tab") { if (panel.tab(e.shiftKey, inside)) e.preventDefault(); }
}, true);
