/**
 * Where the lines a menu says over the view stand: above an item's thumb buttons, where they don't fit beside them
 * (ui/hud.ts, `keepSaysClear`). Those buttons can be a framed world's (core `MenuWorld.buttons`), and a stranger's world
 * is framed with nobody asked: so how high the lines may go is bounded, for every page, and a world's word can never
 * put the client's own lines out of the visitor's sight.
 */

/**
 * The most of the view's height the foot of the lines may be lifted, standing above the buttons: half. Where standing
 * above them would take more, the lines stay where they were: over a button is the lesser harm than a line nobody can
 * read (the orchestrator's ruling, 2026-12-04, sending back NSWP PR 1077).
 */
export const SAYS_LIFT_MOST = 0.5;
/**
 * Whether the lines, as they stand, lie over something of the page's own (a `page` in view-covers.ts: an editor's panel on
 * a phone). There one shows at a time, the newest, as in the menu's own strip: three over a panel hide what somebody is
 * working on. Asked of all the lines together, so that hiding the older ones doesn't answer it the other way.
 */
export function saysOverPage(lines: { x: number; y: number; w: number; h: number }, covers: readonly { x: number; y: number; w: number; h: number }[]): boolean {
  return lines.w > 0 && lines.h > 0 && covers.some((c) => c.x < lines.x + lines.w && c.x + c.w > lines.x && c.y < lines.y + lines.h && c.y + c.h > lines.y);
}

/**
 * How far above the foot of the view the lines' foot stands so that they are clear of the ring a thing goes to, in the
 * middle of a touch screen: above it, where they would reach it as they stand. Neither hides: one line says what the ring
 * is for, and with the ring gone there is no aiming. `was`: they stand above it already, and stay there, so that lines
 * being read don't jump back as an older one goes. Null for where they stand, also where there is no room above, under
 * the sign and the menu's button.
 */
export function saysAboveRing(lines: { x: number; y: number; w: number; h: number }, ring: { x: number; y: number; w: number; h: number }, view: { h: number }, was = false): number | null {
  const beside = lines.x >= ring.x + ring.w + 4 || lines.x + lines.w + 4 <= ring.x;
  if (!(lines.w > 0 && lines.h > 0) || beside) return null;
  if (!was && (lines.y >= ring.y + ring.h + 4 || lines.y + lines.h + 4 <= ring.y)) return null;
  return ring.y - 8 - lines.h < 72 ? null : Math.ceil(view.h - ring.y + 8);
}

/** And above a card of this page's own (a `card` in view-covers.ts), which no framed world can say: on a small phone it is most of it. */
export const SAYS_LIFT_CARD = 0.8;

/**
 * How far above the foot of the view the lines' foot stands, in pixels, or null for where they always stand: beside
 * the buttons where the lines fit as they are (`wide`, from the lines' left edge `from`); else just above the highest
 * button; and never higher than `most` of the view.
 */
export function saysLift(buttons: readonly { x: number; y: number; w: number; h: number }[], view: { w: number; h: number }, from: number, most = SAYS_LIFT_MOST): number | null {
  if (!buttons.length || !(view.h > 0)) return null;
  const left = Math.min(...buttons.map((b) => b.x));
  const top = Math.min(...buttons.map((b) => b.y));
  const wide = Math.min(view.w * 0.8, 360);
  if (left - from - 8 >= wide) return null;
  const lift = Math.ceil(view.h - top + 8);
  if (!Number.isFinite(lift) || lift <= 0 || lift > view.h * most) return null;
  return lift;
}
