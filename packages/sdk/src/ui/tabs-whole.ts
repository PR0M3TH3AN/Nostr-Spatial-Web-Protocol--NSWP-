/**
 * The menu's strip of tabs shows only whole tabs (BitPortal's stranger walk, 2026-12-16: at 375 wide the strip read
 * "Travel, You, Room, Pe…" by the › arrow, "People" cut mid-word, and looked broken rather than slid along). Where the
 * strip has more to one side, a tab not wholly clear of that side's arrow is not shown, and not offered to be pressed:
 * the row ends on a whole tab, with the arrow standing clear of it. The same in the flat menu (ui/hud.ts) and the
 * headset's drawing of it (menu-drawing.ts), from the tabs' own places.
 */

/**
 * The band along a strip slid to `scroll`, `width` wide, in which tabs are shown: from the right of the last tab cut
 * by the left arrow (where there is one) to the left of the first cut by the right arrow. `arrow` is how far each
 * arrow reaches in from its end. Tabs are `{ x, w }` along the strip, unslid. Where no whole tab would be left (a strip
 * narrower than one tab and its arrows), the whole width.
 */
export function wholeTabsBand(tabs: readonly { x: number; w: number }[], scroll: number, width: number, more: { left: boolean; right: boolean }, arrow: number): { from: number; to: number } {
  let from = 0;
  let to = width;
  for (const t of tabs) {
    const x = t.x - scroll;
    if (more.left && x < arrow && x + t.w > from) from = Math.min(width, x + t.w);
    if (more.right && x + t.w > width - arrow && x < to) to = Math.max(0, x);
  }
  if (from < 0) from = 0;
  const whole = tabs.some((t) => t.x - scroll >= from && t.x - scroll + t.w <= to);
  return whole ? { from, to } : { from: 0, to: width };
}

/** Whether a tab, slid to `scroll`, is wholly within the band: shown, and there to press. */
export function wholeTabShown(t: { x: number; w: number }, scroll: number, band: { from: number; to: number }): boolean {
  const x = t.x - scroll;
  return x >= band.from - 0.5 && x + t.w <= band.to + 0.5;
}

/**
 * When the strip slides so that the tab that is up is in sight: when it is chosen or the menu comes up, and when the
 * tabs themselves change around it (tabs that arrive after the menu came up are put in before it, and push it out).
 * A strip the visitor has slid along since then stays where they left it.
 */
export function tabInSight(): {
  /** The strip is drawn: the tab that is up ("" with the menu down) and every tab's id in order. True where it slides. */
  drawn(showing: string, tabs: readonly string[]): boolean;
  /** The visitor slid it: an arrow at its end, the wheel, a finger. The menu's own sliding isn't said here. */
  slid(): void;
} {
  let shown = "";
  let order = "";
  let theirs = false;
  return {
    drawn(showing, tabs) {
      const now = JSON.stringify(tabs);
      const chosen = showing !== shown;
      const moved = now !== order;
      shown = showing;
      order = now;
      if (chosen) theirs = false;
      return showing !== "" && (chosen || (moved && !theirs));
    },
    slid() {
      theirs = true;
    },
  };
}
