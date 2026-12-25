/**
 * What covers a flat screen's view just now, as the kit's own parts say it (docs/backlog/one-dart-gun-everywhere.md): the
 * kit's bar, an item's thumb buttons, the touch pad, and a client's menu over the world. Each part says itself here
 * as it is made, so a page has nothing to remember: what the visitor holds is kept clear of all of it (held-view.ts),
 * and the item's own buttons are placed clear of the bar.
 *
 * A page with something of its own over the view (a search box, an editor's panel) says it with `addViewCover`. The words
 * who somebody is signed in as then stand below it, and of the lines said over it only the newest shows (ui/hud.ts).
 */
import type { HeldCover } from "./held-view.js";

/** A box over the view, in the page's CSS pixels, as `getBoundingClientRect` and the kit's `bounds()` give them. */
export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * What a cover is: a `bar` (the kit's own bar, a client's menu over the world), `buttons` (an item's thumb buttons, the
 * touch pad), or a page's own thing. Buttons keep above the bars; what is held keeps clear of all of them. A `card`
 * (a comment's, comment-sheet.ts, and a game's own buttons, game-hud.ts) lies over what is held: only the lines said keep
 * clear of it. The same for a `ring`: the kit's own mark in the middle of a touch screen, where a thing goes.
 */
export type ViewCoverKind = "bar" | "buttons" | "page" | "card" | "ring";

/** Where that ring is drawn: the middle of the view, as thumb-presses.ts and touch-pad.ts have it. */
export const middleRing = (): ViewBox => ({ x: innerWidth / 2 - 17, y: innerHeight / 2 - 17, width: 34, height: 34 });

const sources = new Map<() => readonly ViewBox[], ViewCoverKind>();

/** Say something over the view, asked each time it is wanted. Returns how to stop saying it. */
export function addViewCover(source: () => readonly ViewBox[], kind: ViewCoverKind = "page"): () => void {
  sources.set(source, kind);
  return () => void sources.delete(source);
}

/** How many pixels of the view's foot the bars cover just now (the kit's bar, a client's menu): 0 where none does. */
export function barsAtFoot(): number {
  if (typeof innerHeight !== "number") return 0;
  return Math.max(0, ...viewCovers(["bar"]).filter((c) => c.y + c.h >= innerHeight - 24 && c.y > innerHeight / 2).map((c) => Math.ceil(innerHeight - c.y)));
}

/**
 * Keep something of the kit's above the bars at the view's foot: `apply` is told how many pixels they cover, at once and
 * whenever it changes (the bar growing as Fire and Reload join it, a client's menu said anew). Returns how to stop.
 */
export function keepAboveBars(apply: (foot: number) => void): () => void {
  let last = -1;
  const look = () => {
    const foot = barsAtFoot();
    if (foot !== last) apply((last = foot));
  };
  look();
  const every = typeof setInterval === "function" ? setInterval(look, 250) : null;
  return () => void (every && clearInterval(every));
}

/** Everything over the view just now but a `card` or a `ring`, from every part that said itself, or only those of `kinds`. A part that throws says nothing. */
export function viewCovers(kinds?: readonly ViewCoverKind[]): HeldCover[] {
  const out: HeldCover[] = [];
  for (const [source, kind] of sources) {
    if (kinds ? !kinds.includes(kind) : kind === "card" || kind === "ring") continue;
    let boxes: readonly ViewBox[] = [];
    try {
      boxes = source();
    } catch {
      boxes = [];
    }
    for (const b of boxes) if ([b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width > 0 && b.height > 0) out.push({ x: b.x, y: b.y, w: b.width, h: b.height });
  }
  return out;
}
