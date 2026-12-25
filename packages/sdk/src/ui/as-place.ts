/**
 * Where "Signed in as …" stands (ui/hud.ts, `sayWho`): at the top centre, and just below whatever can be pressed there. A
 * world may have a bar of its own along the top, and a line that says something for a few seconds never lies over a
 * button. Nobody has to say where theirs are: the page is looked at while the line is up, and only then.
 */
export interface AsBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const AS_PLACE = {
  /** Between the line and what it keeps clear of, in CSS pixels. */
  gap: 8,
  /** Its foot never stands lower than this share of the view's height: further down it is in the way of the view itself. */
  most: 0.45,
  /** Something pressable that covers more of the view than this is the view (a world that is pressed anywhere), not a button on it. */
  whole: 0.4,
} as const;

/** How far below its own place it stands, 0 where that is clear; null where no place near the top is. */
export function asPlace(home: AsBox, buttons: readonly AsBox[], view: { w: number; h: number }): number | null {
  const { gap, most, whole } = AS_PLACE;
  if (![home.x, home.y, home.w, home.h, view.w, view.h].every(Number.isFinite) || !(home.w > 0 && home.h > 0 && view.w > 0 && view.h > 0)) return 0;
  const beside = buttons.filter((b) => b.w > 0 && b.h > 0 && b.w * b.h < view.w * view.h * whole && b.x < home.x + home.w + gap && b.x + b.w > home.x - gap);
  let y = home.y;
  // Each time below the lowest it met, so it ends after as many looks as there are buttons.
  for (;;) {
    const under = beside.filter((b) => b.y < y + home.h + gap / 2 && b.y + b.h > y - gap / 2);
    if (!under.length) return Math.ceil(y - home.y);
    y = Math.max(...under.map((b) => b.y + b.h)) + gap;
    if (y + home.h > view.h * most) return null;
  }
}

const AS_PRESSED = 'button,a[href],input,select,textarea,summary,[role="button"],[role="tab"],[role="switch"],[role="slider"],[role="checkbox"],[role="radio"],[role="menuitem"],[role="toolbar"]';

/**
 * What can be pressed on this page and is there to see, in CSS pixels: in the page itself and in every open shadow root in
 * it, where a world may well have its bar (the Forge's toolbar), but those of `own`, the menu this is for.
 */
export function pressedOnPage(own?: Element): AsBox[] {
  const out: AsBox[] = [];
  const look = (root: ParentNode) => {
    for (const e of root.querySelectorAll<HTMLElement>(AS_PRESSED)) {
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false) out.push({ x: r.x, y: r.y, w: r.width, h: r.height });
    }
    for (const e of root.querySelectorAll("*")) if (e.shadowRoot && e !== own) look(e.shadowRoot);
  };
  if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") look(document);
  return out;
}
