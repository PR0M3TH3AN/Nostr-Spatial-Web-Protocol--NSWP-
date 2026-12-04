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
 * How far above the foot of the view the lines' foot stands, in pixels, or null for where they always stand: beside
 * the buttons where the lines fit as they are (`wide`, from the lines' left edge `from`); else just above the highest
 * button; and never higher than `SAYS_LIFT_MOST` of the view.
 */
export function saysLift(buttons: readonly { x: number; y: number; w: number; h: number }[], view: { w: number; h: number }, from: number): number | null {
  if (!buttons.length || !(view.h > 0)) return null;
  const left = Math.min(...buttons.map((b) => b.x));
  const top = Math.min(...buttons.map((b) => b.y));
  const wide = Math.min(view.w * 0.8, 360);
  if (left - from - 8 >= wide) return null;
  const lift = Math.ceil(view.h - top + 8);
  if (!Number.isFinite(lift) || lift <= 0 || lift > view.h * SAYS_LIFT_MOST) return null;
  return lift;
}
