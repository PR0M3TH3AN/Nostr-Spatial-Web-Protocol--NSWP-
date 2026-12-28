/**
 * What the menu's own parts cover of the view at each edge, from where they are drawn (`Hud.cover`), and a way for
 * whoever passes that on to hear when it may have changed.
 *
 * Kept apart from the menu's own file for the reason sheet-box.ts is: the port and the keeper are loaded with the page,
 * and the menu may be fetched later. Neither is a name a world or a client uses.
 */
type CoverBox = Pick<DOMRect, "top" | "bottom" | "width" | "height">;

/**
 * The mark at the top and the bar at the foot, as they are laid out in a view this high. A part that has no size
 * covers nothing: just mounted, or not shown, its box is all zeros, and read as a place it would be the view's top.
 */
export function edgesCovered(mark: CoverBox, bar: CoverBox, high: number): { top: number; bottom: number; left: number; right: number } {
  const laidOut = (b: CoverBox) => b.width > 0 && b.height > 0;
  return { top: laidOut(mark) ? Math.max(0, Math.round(mark.bottom)) : 0, bottom: laidOut(bar) ? Math.max(0, Math.round(high - bar.top)) : 0, left: 0, right: 0 };
}

const coverHearers = new WeakMap<object, Set<() => void>>();

/** Hear when what this menu covers may have changed: ask it again then. Returns how to stop. */
export function onCoverChange(menu: object | null, fn: () => void): () => void {
  if (!menu) return () => {};
  const fns = coverHearers.get(menu) ?? new Set();
  coverHearers.set(menu, fns.add(fn));
  return () => void fns.delete(fn);
}

/** A menu says that what it covers may have changed: its bar has been laid out, or its client has said it anew. */
export function coverMayHaveChanged(menu: object | null): void {
  for (const fn of [...((menu && coverHearers.get(menu)) || [])]) fn();
}

/**
 * Watches the parts a menu's cover is measured from, and says so as one is laid out, grown or put away. A browser reports
 * a size only at a drawn frame, and only where it isn't the one it reported last. So a part measured without a size, and
 * back before the next frame, would never be reported, and "covers nothing" would stand: whoever measures one so says it
 * (`unsized`), and it is watched afresh, which reports it whenever it next has a size.
 */
export function watchCover<P extends Element>(menu: object, parts: readonly P[]): { unsized(part: P): void; stop(): void } {
  const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => coverMayHaveChanged(menu));
  for (const part of parts) watch?.observe(part);
  return {
    unsized(part) {
      watch?.unobserve(part);
      watch?.observe(part);
    },
    stop: () => watch?.disconnect(),
  };
}
