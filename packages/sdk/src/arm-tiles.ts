/**
 * The two tiles on the forearm in a headset, painted: the arch (BitPortal's menu) and the world's own, in its colour
 * (docs/backlog/headset-menu-on-the-arm.md). The kit's own worlds hang them in their scene (console.ts); a world of
 * another engine is handed the same pixels (engine-console.ts, `armTiles`). Two of the kit's glass tiles, as the flat
 * menu's (ui/mark.ts).
 */
import type { UiView } from "./ui/model.js";
import { ICONS } from "./ui/icons.js";
import { MARK, paintMark } from "./ui/mark.js";

/** Each tile's picture, in pixels. */
export const ARM_TILE_PX = { w: 256, h: 280 } as const;

/** The arch: the mark with no words, lit while aimed at. Nothing blurs behind it here, so its glass covers more. */
export function paintArchTile(c: CanvasRenderingContext2D, w: number, h: number, theme: Pick<UiView["theme"], "accent" | "ink" | "glass">, hot: boolean): void {
  c.clearRect(0, 0, w, h);
  // A little room at the edge, so its own edge isn't cut.
  const scale = Math.min((w - 8) / MARK.tile.w, (h - 8) / MARK.tile.h);
  paintMark(c, { x: (w - MARK.tile.w * scale) / 2, y: (h - MARK.tile.h * scale) / 2, scale, accent: theme.accent, ink: theme.ink, glass: theme.glass, lit: hot, glassAlpha: 0.86 });
}

/** What the world's tile is drawn from: a `UiView` has it, and so does whoever reads the controls for these alone. */
export interface WorldTileView {
  readonly theme: Pick<UiView["theme"], "ink" | "glass">;
  readonly world: Pick<NonNullable<UiView["world"]>, "icon" | "picture" | "accent"> | null;
}

/** The world's tile: the same tile in the world's colour, with its icon or picture in place of the arch. Blank for none. */
export function paintWorldTile(c: CanvasRenderingContext2D, w: number, h: number, v: WorldTileView, hot: boolean): void {
  const world = v.world;
  c.clearRect(0, 0, w, h);
  if (!world) return;
  const picture = world.picture?.() ?? null;
  const scale = Math.min((w - 8) / MARK.tile.w, (h - 8) / MARK.tile.h);
  const x = (w - MARK.tile.w * scale) / 2;
  const y = (h - MARK.tile.h * scale) / 2;
  paintMark(c, { x, y, scale, accent: world.accent, ink: v.theme.ink, glass: v.theme.glass, lit: hot, glassAlpha: 0.86 });
  // The arch the tile was painted with is covered: the tile's glass again over its middle, then the world's face.
  const face = MARK.tile.w * 0.6 * scale;
  const fx = x + (MARK.tile.w * scale - face) / 2;
  const fy = y + (MARK.tile.h * scale - face) / 2;
  c.save();
  c.beginPath();
  c.roundRect(fx - 6, fy - 6, face + 12, face + 12, 10);
  c.fillStyle = v.theme.glass;
  c.fill();
  c.restore();
  if (picture) {
    try {
      c.save();
      c.beginPath();
      c.roundRect(fx, fy, face, face, 12);
      c.clip();
      c.drawImage(picture, fx, fy, face, face);
      c.restore();
      return;
    } catch {
      c.restore();
    }
  }
  const path = new Path2D(ICONS[world.icon ?? "list"]);
  c.save();
  c.translate(fx, fy);
  c.scale(face / 24, face / 24);
  c.strokeStyle = world.accent;
  c.lineWidth = 1.8;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke(path);
  c.restore();
}
