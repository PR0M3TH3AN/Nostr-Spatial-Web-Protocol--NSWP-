// What a place's light is worked out from, read off the place as it stands: the building, the furniture, every lamp.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import type { Studio } from "./voxel/studio.js";
import { mainLamp, placeCapacity, type PlaceJob, type PlaceLamp, type PlaceRoom } from "./place-bake.js";
import { placeShell } from "./place-shell.js";
import { roomStride, type RoomXYZ } from "./room-depth.js";
import { roomBoxes } from "./room-bounce.js";
import { boxTracer, tubeOf } from "./room-share-bake.js";
import { bedroom, cellar, deck } from "./voxel/storeys.js";
import { radians, toPlan } from "./voxel/frame.js";

/** A mood turns some lamps down. In the evening of the guard room (room-atmosphere.ts) that is its own four. */
export type PlaceMood = { name: string; dim: (at: RoomXYZ, spot: boolean) => number };
export const asBuilt: PlaceMood = { name: "built", dim: () => 1 };

/** How finely the air of a room is told whose walls are no boxes: they take all their light from it. */
const closeAir = .125;
/** Every room as a box: each floor of one by itself, up to the next one's, so that a stairway belongs to somebody. What has no roof is no room. */
export function roomsOf({ blocks }: Pick<Studio, "blocks">): (Pick<PlaceRoom, "min" | "max" | "step"> & { first: boolean })[] {
  return blocks.flatMap(r => {
    if (r.type !== "room" || !r.roof && !blocks.some(p => p.type === "floor" && p.y === r.y + r.h && p.x < r.x + r.w && p.x + p.w > r.x && p.z < r.z + r.d && p.z + p.d > r.z)) return [];
    const turned = radians(r.frame), free = !!r.sketch || Math.abs(Math.sin(2 * turned)) > 1e-3;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, k]) => toPlan(r.frame, r.x + i! * r.w, r.z + k! * r.d)), x = corners.map(c => c.x), z = corners.map(c => c.z);
    const floors = [[r.y, r.y + r.h], ...(r.floors?.above ? [[r.y + r.h, r.y + r.h + deck + bedroom]] : []), ...(r.floors?.below ? [[r.y - cellar, r.y]] : [])];
    return floors.map(([y, top]) => ({ min: [Math.min(...x), y!, Math.min(...z)].map(v => v / 1000) as RoomXYZ, max: [Math.max(...x), top!, Math.max(...z)].map(v => v / 1000) as RoomXYZ, ...(free ? { step: closeAir } : {}), first: y === r.y }));
  });
}
type Rooms = readonly Pick<PlaceRoom, "min" | "max">[];
/** Which rooms are one building: a hand's breadth apart or less. */
export function buildings(rooms: Rooms): number[][] {
  const out: number[][] = [], touch = (i: number, j: number) => [0, 1, 2].every(k => rooms[i]!.min[k]! <= rooms[j]!.max[k]! + .6 && rooms[j]!.min[k]! <= rooms[i]!.max[k]! + .6);
  rooms.forEach((_, i) => { const near = out.filter(g => g.some(j => touch(i, j))); for (const g of near) out.splice(out.indexOf(g), 1); out.push([...near.flat(), i]); });
  return out;
}
/** The open air around a building, as far as any lamp's light really gets, through a door or a window or from a lamp outside: found by looking, a metre a step. */
function openAir(all: Rooms, own: readonly number[], lamps: readonly PlaceLamp[], blocked: ReturnType<typeof boxTracer>): PlaceRoom | undefined {
  const rooms = own.map(i => all[i]!), least = (k: number) => Math.min(...rooms.map(r => r.min[k]!)) - .4, most = (k: number) => Math.max(...rooms.map(r => r.max[k]!)) + .4;
  const min = [0, 1, 2].map(least) as RoomXYZ, max = [0, 1, 2].map(most) as RoomXYZ, near = lamps.filter(l => !l.sun && l.at.every((v, k) => v > min[k]! - l.range && v < max[k]! + l.range)), lo = [...min], hi = [...max];
  if (!near.length) return;
  for (const l of near) {
    const [ax, ay, az] = l.at, n = Math.ceil(l.range);
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) {
      const far = Math.hypot(x, y, z), p = [ax + x, ay + y, az + z];
      if (!far || far >= l.range || l.cone && -y / far < l.cone.outer || p.every((v, k) => v > lo[k]! && v < hi[k]!)) continue;
      if (all.some(r => p.every((v, k) => v >= r.min[k]! && v <= r.max[k]!)) || blocked(ax, ay, az, x / far, y / far, z / far, far)) continue;
      p.forEach((v, k) => { lo[k] = Math.min(lo[k]!, v - .5); hi[k] = Math.max(hi[k]!, v + .5); });
    }
  }
  return { min: lo as RoomXYZ, max: hi as RoomXYZ, pitch: .04, main: -1, step: .5, around: true };
}

/** Every door shut, as rows of boxes: gates, and doors that slide in their wall. It is what a place's light is made with. How a door stands on the page never
 *  comes into its key, so an open door doesn't make a room's light a stranger's. A door of another kind adds its leaves here. */
function shutLeaves(b: Blockout, fx: Pick<Workshop, "fixtures" | "list">): number[] {
  const rows: number[] = [], at = new T.Vector3(), size = new T.Vector3(), { parts, plans } = b.roomGeometry;
  for (const [id, m] of fx.fixtures) if (fx.list[id]?.kind === "Gate") rows.push(m.position.x, m.position.y, m.position.z, m.scale.x / 2, m.scale.y / 2, m.scale.z / 2, Math.cos(m.rotation.y), Math.sin(m.rotation.y));
  for (const part of parts) if ("sliding" in part && part.sliding) {
    const m = plans[part.index]!.matrix;
    part.box.getCenter(at).applyMatrix4(m); part.box.getSize(size).multiplyScalar(.5);
    rows.push(at.x, at.y, at.z, size.x, size.y, size.z, m.elements[0]!, m.elements[8]!);
  }
  return rows;
}

/** The beams along a flight of stairs. They stand among the boxes as if they lay level, right across the side of the stairs, and what they
 *  seemed to cover there was filled in from its edges, in stripes. Out they go, and a lamp meets them as they lean. */
function leaning(b: Blockout, still: { boxes: Float32Array; colors: Uint32Array; structureCount: number }) {
  const { parts, plans } = b.roomGeometry, at = new T.Vector3(), size = new T.Vector3(), triangles: number[] = [], gone = new Set<number>(), rows = still.boxes.length / roomStride;
  for (const part of parts) {
    if (!part.stringer) continue;
    const plan = plans[part.index]!.matrix, { across, slope } = part.stringer, middle = part.box.getCenter(new T.Vector3());
    part.box.getSize(size).multiplyScalar(.5);
    at.copy(middle).applyMatrix4(plan);
    for (let i = still.structureCount; i < rows; i++) if (at.toArray().every((v, k) => Math.abs(v - still.boxes[i * roomStride + k]!) < 1e-3) && size.toArray().every((v, k) => Math.abs(v - still.boxes[i * roomStride + 3 + k]!) < 1e-3)) gone.add(i);
    const corner = (n: number) => { const x = n & 1 ? size.x : -size.x, z = n & 4 ? size.z : -size.z; return at.set(middle.x + x, middle.y + (n & 2 ? size.y : -size.y) + slope * (across ? z : x), middle.z + z).applyMatrix4(plan).toArray(); };
    for (const [p, q, r, s] of [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]] as const) triangles.push(...corner(p), ...corner(q), ...corner(r), ...corner(p), ...corner(r), ...corner(s));
  }
  const kept = Array.from({ length: rows }, (_, i) => i).filter(i => !gone.has(i));
  return { triangles, boxes: Float32Array.from(kept.flatMap(i => [...still.boxes.subarray(i * roomStride, (i + 1) * roomStride)])), colors: Uint32Array.from(kept, i => still.colors[i]!) };
}

/** Two centimetres in these many first rooms, where one spends time or walks close by. Four in the others. `whole`: every floor, rooms with free outlines, and the air around them. The guard quarters were made without. */
export function placeJob(b: Blockout, fx: Pick<Workshop, "models" | "root" | "fixtures" | "list">, moods: readonly PlaceMood[], fine: number, whole = false): PlaceJob {
  const rooms = b.coatings.shade.rooms, standing = rooms.standing(b), { structureCount } = standing, { boxes: still, colors, triangles: beams } = leaning(b, standing), shapes = fx.models?.roomShapes() ?? { triangles: new Float32Array(), starts: [], origins: [], tubes: [] };
  const doors = shutLeaves(b, fx);
  const boxes = new Float32Array(still.length + doors.length), paint = new Uint32Array(boxes.length / roomStride).fill(0x808080);
  boxes.set(still); boxes.set(doors, still.length); paint.set(colors);
  const palette = b.palette(b.state), free = placeShell(b, i => { const { tint, finish } = b.state.blocks[i]!; return tint ?? palette[finish]; });
  const shell = beams.length ? { triangles: Float32Array.from([...free?.triangles ?? [], ...beams]), boxes: free?.boxes ?? new Float32Array(), colors: free?.colors ?? new Uint32Array() } : free;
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
  // The guard quarters' rooms in the order they were made in, and their lower floor after them. Elsewhere the floors one comes in on are first: they get the finest samples.
  const floors = roomsOf(b.state), ground = b.state.blocks.filter(r => r.type === "room" && !r.sketch).map(r => ({ min: [r.x, r.y, r.z].map(v => v / 1000) as RoomXYZ, max: [r.x + r.w, r.y + r.h, r.z + r.d].map(v => v / 1000) as RoomXYZ }));
  const list: PlaceRoom[] = (whole ? floors.map(({ first, ...f }) => ({ f, first })).sort((a, b) => +b.first - +a.first).map(({ f }) => f) : [...ground, ...floors.map(({ first: _, ...f }) => f).filter(f => !ground.some(g => f.min.every((v, k) => Math.abs(v - g.min[k]!) < .01)))])
    .map((r, i) => ({ ...r, pitch: i < fine ? .02 : .04, main: mainLamp(r, lamps) }));
  if (whole) {
    const blocked = boxTracer(roomBoxes(boxes).concat(shell ? roomBoxes(shell.boxes) : [])), rooms = list.slice();
    list.push(...buildings(rooms).flatMap(own => openAir(rooms, own, lamps, blocked) ?? []));
  }
  if (list.length > placeCapacity) throw Error("Too many rooms for one file: " + list.length);
  return { rooms: list, lamps, moods: moods.map(m => m.name), boxes, structureCount, colors: paint, shapes, ...(shell ? { shell } : {}), sky: rooms.skyNow(b) };
}
