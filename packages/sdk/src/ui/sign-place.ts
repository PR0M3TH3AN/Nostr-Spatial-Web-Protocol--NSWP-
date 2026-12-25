/**
 * Where "Your menu is behind this sign" stands (ui/hud.ts): beside the sign itself, with a tail that points at it.
 * In a top corner it hangs under the sign, below anything that can be pressed there (a world's own bar along the top);
 * in a bottom corner it stands at the sign's side, where the lines said over the view aren't.
 */
import { asPlace, type AsBox } from "./as-place.js";

export const SIGN_PLACE = {
  /** Between the sign and its line, in CSS pixels: room for the tail. */
  gap: 12,
  /** The line never comes nearer to the view's edge than this. */
  edge: 8,
  /** The tail's middle is never nearer to the line's own end than this. */
  tail: 14,
} as const;

export interface SignPlace {
  x: number;
  y: number;
  /** Which side of the line its tail is on: the one the sign is at. */
  side: "top" | "left" | "right";
  /** How far along that side the tail's middle is. */
  tail: number;
}

/** Null where there is no sign to stand beside, or no room under it that is clear: it is said as any other line then. */
export function signPlace(sign: AsBox, line: { w: number; h: number }, view: { w: number; h: number }, pressed: readonly AsBox[] = []): SignPlace | null {
  if (!(sign.w > 0 && sign.h > 0 && line.w > 0 && line.h > 0 && view.w > 0 && view.h > 0)) return null;
  const { gap, edge, tail } = SIGN_PLACE;
  const within = (at: number, size: number, all: number) => Math.max(edge, Math.min(at, all - edge - size));
  const along = (at: number, size: number) => Math.max(Math.min(tail, size / 2), Math.min(at, size - Math.min(tail, size / 2)));
  const right = sign.x + sign.w / 2 > view.w / 2;
  if (sign.y + sign.h / 2 > view.h / 2) {
    const x = right ? sign.x - gap - line.w : sign.x + sign.w + gap;
    if (x < edge || x + line.w > view.w - edge) return null;
    const y = within(sign.y + sign.h / 2 - line.h / 2, line.h, view.h);
    return { x, y, side: right ? "right" : "left", tail: along(sign.y + sign.h / 2 - y, line.h) };
  }
  const x = within(right ? sign.x + sign.w - line.w : sign.x, line.w, view.w);
  const home = sign.y + sign.h + gap;
  const down = asPlace({ x, y: home, w: line.w, h: line.h }, pressed, view);
  return down === null ? null : { x, y: home + down, side: "top", tail: along(sign.x + sign.w / 2 - x, line.w) };
}
