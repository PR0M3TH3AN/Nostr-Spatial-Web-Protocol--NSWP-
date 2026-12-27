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

/** Where the open tab stands along the strip, how wide the strip is, how far it is slid (`end`: as far as it goes), and whether the tab is there to see. */
export interface TabStands {
  id: string;
  x: number;
  w: number;
  wide: number;
  at: number;
  end: boolean;
  seen: boolean;
}

/**
 * Whether the open tab, seen until now, is out of sight because the strip was laid out anew: larger text, a tab come or
 * gone before it, a narrower menu. Then it is brought back. A strip the visitor slid along stays where they left it, also
 * where both came between two looks, as on a slow page: a new layout alone never slides a strip on, and slides it back
 * only as far as its new end.
 */
export function tabMovedAway(was: TabStands | null, now: TabStands): boolean {
  const slid = !!was && (now.at > was.at + 1 || (now.at < was.at - 1 && !now.end));
  return !!was && !slid && was.seen && !now.seen && was.id === now.id && (was.x !== now.x || was.w !== now.w || was.wide !== now.wide);
}

/** Whether a tab, slid to `scroll`, is wholly within the band: shown, and there to press. */
export function wholeTabShown(t: { x: number; w: number }, scroll: number, band: { from: number; to: number }): boolean {
  const x = t.x - scroll;
  return x >= band.from - 0.5 && x + t.w <= band.to + 0.5;
}
