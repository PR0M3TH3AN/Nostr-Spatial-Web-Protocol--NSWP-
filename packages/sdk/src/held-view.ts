/**
 * Where a held thing sits in a flat screen's view, at a desk and on a phone alike (docs/plans/games-with-items.md,
 * step 6): placed by **shares of the view** (so far across, so far down), and set no nearer than keeps it within a
 * share of the view's width and height, so it is in the same corner and about the same size on every screen. The
 * playground's way (nswp-agents, `src/embed/held-view.ts`, D177), with its hold (D178): seen from behind, low to the
 * right and near, turned in only a little, its grip running off the foot of the view where the hand holding it would
 * be. What is on its near side (a clip) shows because it is placed off to the right and near, not because it is
 * turned: turned in far enough to show a clip, a thin grip showed flat on, like a card (D178).
 *
 * And clear of what the visitor presses: the kit's bar, and on a touch screen the thumb buttons. It moves the least it
 * can, across first, then up.
 *
 * Plain arithmetic: whoever draws hands in the camera's field of view, the view's shape and size, and what covers
 * it, and puts the thing where this says.
 */

/** How a thing is held in view: where its middle is, how it is turned, and how much of the view it may take. */
export interface ViewHold {
  /** Its middle, as shares of the view: 0 the left edge to 1 the right; 0 the top to 1 the foot. */
  across: number;
  down: number;
  /** Metres in front of the eye, at the least. */
  depth: number;
  /** The most of the view's width, and of its height, it may take: a narrow view sets it farther off. */
  widest: number;
  tallest: number;
  /** Its turn, radians about x, y and z: in toward the middle (y), a little tipped (x) and canted (z). */
  turn: [number, number, number];
}

/**
 * At the hip, from behind: low in the right-hand corner and near, turned in 0.07 of a radian so it points where the
 * sight in the middle does, its grip off the foot of the view (D178, measured in the playground's yard).
 */
export const HELD_HOLD: ViewHold = {
  across: 0.72,
  down: 0.9,
  depth: 0.38,
  widest: 0.3,
  tallest: 0.62,
  turn: [0.05, 0.07, 0.02],
};

/**
 * Held with a touch screen's stick and buttons up, the phone upright (docs/plans/intent-in-every-mode.md, section 5;
 * step 6's pictures, 2026-12-02): low and right of the middle, its grip off the foot of the view, no more than 0.38 of
 * the view's height, and across 0.59, not the plan's 0.6, the most that keeps 8 px clear of Fire on a phone 390 wide.
 * On its side a phone is held as at a desk (`HELD_HOLD`).
 */
export const HELD_HOLD_TOUCH: ViewHold = {
  across: 0.59,
  down: 0.9,
  depth: 0.38,
  widest: 0.42,
  tallest: 0.38,
  turn: [0.05, 0.07, 0.02],
};

/** A thing's size as it is held: metres across (its box's x), base to top (y), and front to back (z). */
export interface HeldSize {
  wide: number;
  tall: number;
  long: number;
}

/** An item's box, `[x, y, z]` in metres, as held. */
export const heldSize = (size: readonly number[]): HeldSize => ({ wide: size[0] ?? 0.2, tall: size[1] ?? 0.3, long: size[2] ?? 0.2 });

/** How wide and tall a thing looks, turned as it is held (its box's shadow on the view), in metres. */
export function shownSize(size: HeldSize, turn: readonly number[]): { wide: number; tall: number } {
  const [rx, ry, rz] = turn.map(Math.abs) as [number, number, number];
  // Turned about y, its length swings across; canted about z, its height leans across; tipped about x, its length rises.
  const wide = size.wide * Math.cos(ry) + size.long * Math.sin(ry) + size.tall * Math.sin(rz);
  const tall = size.tall * Math.cos(rz) * Math.cos(rx) + size.wide * Math.sin(rz) + size.long * Math.sin(rx);
  return { wide, tall };
}

/** How far nearer the eye than its middle a held thing's near end is, in metres: half its length, as turned. */
const nearEnd = (size: HeldSize, turn: readonly number[]): number => (size.long / 2) * Math.cos(turn[1] ?? 0) * Math.cos(turn[0] ?? 0);

/** The view: its field of view top to foot (degrees), and its width over its height. */
export interface HeldViewShape {
  fov: number;
  aspect: number;
}

/**
 * Where to put a held thing's middle in front of the eye, in the camera's own space (x to the right, y up, -z ahead),
 * and how far off that is.
 */
export function placeInView(view: HeldViewShape, hold: ViewHold, size: HeldSize): { x: number; y: number; z: number; depth: number } {
  const half = Math.tan((view.fov * Math.PI) / 360);
  const shown = shownSize(size, hold.turn);
  // No nearer than keeps it within its share of the view, across and up, measured at its near end: a thing held
  // from behind runs away from the eye, and its near end is what fills the view.
  const back = nearEnd(size, hold.turn);
  const depth = Math.max(hold.depth, back + shown.wide / (2 * half * view.aspect * hold.widest), back + shown.tall / (2 * half * hold.tallest));
  return { x: (2 * hold.across - 1) * depth * half * view.aspect, y: (1 - 2 * hold.down) * depth * half, z: -depth, depth };
}

/** Where a place in the camera's own space falls on the view, as shares of it (the other way round, for a check). */
export function shareOfView(view: HeldViewShape, p: { x: number; y: number; z: number }): { across: number; down: number } {
  const half = Math.tan((view.fov * Math.PI) / 360);
  const d = -p.z;
  return { across: (p.x / (d * half * view.aspect) + 1) / 2, down: (1 - p.y / (d * half)) / 2 };
}

/** The box a held thing takes on the view, in shares of it: its left, top, right and foot. */
export function heldBox(view: HeldViewShape, hold: ViewHold, size: HeldSize): { left: number; top: number; right: number; foot: number } {
  const half = Math.tan((view.fov * Math.PI) / 360);
  const at = placeInView(view, hold, size);
  const shown = shownSize(size, hold.turn);
  // As its near end shows it: the largest it looks.
  const near = Math.max(0.05, at.depth - nearEnd(size, hold.turn));
  const w = shown.wide / (2 * near * half * view.aspect);
  const h = shown.tall / (2 * near * half);
  return { left: hold.across - w / 2, top: hold.down - h / 2, right: hold.across + w / 2, foot: hold.down + h / 2 };
}

/** Something over the view a held thing keeps clear of, in the page's pixels. */
export interface HeldCover {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The least room kept between a held thing and what is pressed, in pixels. */
export const HELD_CLEAR = 8;

/**
 * The hold moved the least it can so the thing is clear of each of `covers` (the bar, the thumb buttons), on a view
 * `width` by `height` pixels: first across, away from what it meets and no further than keeps it on the view, and
 * where that won't do (on a phone, the thumb buttons fill the corner and the bar the whole foot), up, above them.
 * What is below the foot of the view is never in the way: a grip running off it is meant.
 */
export function clearOf(view: HeldViewShape & { width: number; height: number }, hold: ViewHold, size: HeldSize, covers: readonly HeldCover[]): ViewHold {
  const { width, height } = view;
  const near = covers.filter((c) => c.w > 0 && c.h > 0 && c.y < height && c.x < width && c.x + c.w > 0);
  if (!near.length || width <= 0 || height <= 0) return hold;
  const box = (h: ViewHold) => {
    const b = heldBox(view, h, size);
    return { left: b.left * width, top: b.top * height, right: b.right * width, foot: Math.min(b.foot * height, height) };
  };
  const meets = (h: ViewHold) => {
    const b = box(h);
    return near.filter((c) => c.x < b.right + HELD_CLEAR && c.x + c.w > b.left - HELD_CLEAR && c.y < b.foot + HELD_CLEAR && c.y + c.h > b.top - HELD_CLEAR);
  };
  let inTheWay = meets(hold);
  if (!inTheWay.length) return hold;
  // Across: right, past whatever it meets, as long as it stays on the view.
  const b = box(hold);
  const past = Math.max(...inTheWay.map((c) => c.x + c.w)) + HELD_CLEAR - b.left;
  if (b.right + past <= width) {
    const moved = { ...hold, across: hold.across + past / width };
    if (!meets(moved).length) return moved;
  }
  // Up: its foot above the highest of what it meets, there and on the way.
  let up = hold;
  for (let i = 0; i < 4 && inTheWay.length; i++) {
    const top = Math.min(...inTheWay.map((c) => c.y));
    const lift = box(up).foot - (top - HELD_CLEAR);
    up = { ...up, down: up.down - lift / height };
    inTheWay = meets(up);
  }
  return up;
}
