// What a world's stained panes do to the light that goes through them, for whoever works light out in a worker (room-light.ts, lighting-probes.ts).
import * as T from "three";
import type { RoomXYZ } from "./room-depth.js";
import type { RoomGlass } from "./room-glass.js";

type Pane = { style?: string; tint: number; opacity: number; scale: number; lead: number; seed: number };
export function stainedGlass(pane: Pane, panes: readonly T.Object3D[]): RoomGlass {
  const planes: number[] = [];
  for (const { position: p, rotation, scale } of panes) planes.push(p.x, p.y, p.z, Math.cos(rotation.y), Math.sin(rotation.y), 1 / scale.x, 1 / scale.y);
  return { planes, scale: pane.scale, seed: pane.seed, lead: pane.lead * .01, strength: Math.min(1, pane.opacity * .035), tint: new T.Color(pane.tint).lerp(new T.Color(1, 1, 1), .45).toArray() as RoomXYZ };
}
export const sameGlass = (a?: RoomGlass, b?: RoomGlass) => a === b || !!a && !!b && a.planes.length === b.planes.length && a.planes.every((n, i) => Math.abs(n - b.planes[i]!) <= 1e-5) &&
  a.seed === b.seed && a.scale === b.scale && a.lead === b.lead && a.strength === b.strength && a.tint.every((n, i) => n === b.tint[i]);
