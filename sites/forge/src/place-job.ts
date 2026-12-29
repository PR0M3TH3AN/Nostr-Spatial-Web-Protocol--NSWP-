// What a place's light is worked out from, read off the place as it stands: the building, the furniture, every lamp.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { mainLamp, type PlaceJob, type PlaceLamp, type PlaceRoom } from "./place-bake.js";
import { roomStride, type RoomXYZ } from "./room-depth.js";
import { tubeOf } from "./room-share-bake.js";

/** A mood turns some lamps down. In the evening of the guard room (room-atmosphere.ts) that is its own four. */
export type PlaceMood = { name: string; dim: (at: RoomXYZ, spot: boolean) => number };
export const asBuilt: PlaceMood = { name: "built", dim: () => 1 };

/** Two centimetres in these many first rooms, where one spends time or walks close by. Four in the others. */
export function placeJob(b: Blockout, fx: Pick<Workshop, "models" | "root" | "fixtures" | "list">, moods: readonly PlaceMood[], fine: number): PlaceJob {
  const rooms = b.coatings.shade.rooms, { boxes: still, colors, structureCount } = rooms.standing(b), shapes = fx.models?.roomShapes() ?? { triangles: new Float32Array(), starts: [], origins: [], tubes: [] };
  // Doors count as they stand when one arrives.
  const doors: number[] = [];
  for (const [id, m] of fx.fixtures) if (fx.list[id]?.kind === "Gate") doors.push(m.position.x, m.position.y, m.position.z, m.scale.x / 2, m.scale.y / 2, m.scale.z / 2, Math.cos(m.rotation.y), Math.sin(m.rotation.y));
  const boxes = new Float32Array(still.length + doors.length), paint = new Uint32Array(boxes.length / roomStride).fill(0x808080);
  boxes.set(still); boxes.set(doors, still.length); paint.set(colors);
  const colour = new T.Color(), rgb = (c: T.Color, power: number) => c.toArray().map(v => v * power) as RoomXYZ;
  const lamps: PlaceLamp[] = b.roomFixtures.map((l, i) => {
    const at = b.roomPoints[i]!.position.toArray() as RoomXYZ, range = l.range / 1000;
    return { at, range, rgb: rgb(colour.setHex(l.color), l.power), power: moods.map(m => m.dim(at, false)), half: tubeOf([...at, range], shapes.tubes) };
  });
  fx.root?.traverse(o => {
    if (!(o instanceof T.SpotLight)) return;
    const at = o.position.toArray() as RoomXYZ, way = o.target.position.clone().sub(o.position).normalize().toArray() as RoomXYZ;
    lamps.push({ at, range: o.distance, rgb: rgb(o.color, o.intensity), power: moods.map(m => m.dim(at, true)), cone: { way, outer: Math.cos(o.angle), inner: Math.cos(o.angle * (1 - o.penumbra)) } });
  });
  // The sun comes in through a window or an open door. It is as strong as it is between two clouds.
  const { roomSun: sun } = b, way = sun.position.clone().sub(sun.target.position).normalize(), strength = rooms.sunNow(b);
  if (way.y > .02 && strength > 0) lamps.push({ at: way.toArray() as RoomXYZ, range: Infinity, rgb: rgb(sun.color, strength), power: moods.map(() => 1), sun: true });
  const list: PlaceRoom[] = b.state.blocks.filter(r => r.type === "room" && !r.sketch).map((r, i) => {
    const min = [r.x, r.y, r.z].map(v => v / 1000) as RoomXYZ, max = [r.x + r.w, r.y + r.h, r.z + r.d].map(v => v / 1000) as RoomXYZ;
    return { min, max, pitch: i < fine ? .02 : .04, main: mainLamp({ min, max }, lamps) };
  });
  return { rooms: list, lamps, moods: moods.map(m => m.name), boxes, structureCount, colors: paint, shapes, sky: rooms.skyNow(b) };
}
