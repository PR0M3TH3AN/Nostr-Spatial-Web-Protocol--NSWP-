import type { EntryPointSpec } from "@nswp/core";
import { usual, type Heights } from "./heights.js";

// Stored positions are mm. terrain anchors derive Y. A selected floor keeps
// a height hint so placing a spawn indoors won't put it on an upper storey.
export interface Anchor {
  x: number;
  z: number;
  floor?: number;
}
export interface Spawn extends Anchor {
  kind: "spawn";
  id: "main-entrance";
  yaw: number;
}
export type Entity = Spawn;
export const defaultEntrance: Spawn = { id: "main-entrance", kind: "spawn", x: 0, z: 4000, yaw: 0 };

export function entities(input: unknown, at: Heights = usual): Entity[] | undefined {
  if (input === undefined) return;
  if (!Array.isArray(input) || input.length > 1) throw Error("Only one main entrance is supported.");
  if (!input.length) return;
  const e = input[0];
  const within = (v: number, min: number, max: number) => Number.isSafeInteger(v) && v >= min && v <= max;
  if (
    !e ||
    e.kind !== "spawn" ||
    e.id !== "main-entrance" ||
    !within(e.x, -320000, 320000) ||
    !within(e.z, -320000, 320000) ||
    !within(e.yaw, 0, 359) ||
    (e.floor !== undefined && !within(e.floor, at.low, at.high)) ||
    Object.keys(e).some((k) => !["id", "kind", "x", "z", "yaw", "floor"].includes(k))
  )
    throw Error("Invalid entrance entity.");
  return [{ id: e.id, kind: e.kind, x: e.x || 0, z: e.z || 0, yaw: e.yaw || 0, ...(e.floor === undefined ? {} : { floor: e.floor || 0 }) }];
}

export function entrance(list?: Entity[]) {
  return list?.find((e) => e.id === "main-entrance") ?? defaultEntrance;
}

const formation = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [-2, 0],
  [2, 0],
  [0, 1],
  [-1, 1],
  [1, 1],
];
export function places(anchor: Spawn) {
  const angle = (anchor.yaw * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return formation.map(([u, v]) => ({
    x: anchor.x + Math.round((u * c + v * s) * 1200),
    z: anchor.z + Math.round((v * c - u * s) * 1200),
  }));
}

export function entryPoint(anchor: Spawn): EntryPointSpec {
  // Forge offsets the ground under the rig. Kit arrival Y stays zero.
  const [first, ...rest] = places(anchor).map(({ x, z }) => ({
    position: [x / 1000, 0, z / 1000] as [number, number, number],
    yaw: anchor.yaw,
  }));
  return { ...first, places: rest };
}

export interface Support {
  height(x: number, z: number, floor?: number): number;
  water(x: number, z: number): number;
  clear(x: number, y: number, z: number): boolean;
}

const footprint = [
  [300, 0],
  [-300, 0],
  [0, 300],
  [0, -300],
];
// Match Forge's walk-to-point boundary. The classic map keeps its circular
// walking area. The larger map includes the corners of its editable square.
export function withinWalkArea(x: number, z: number, half = 32000) {
  return half >= 160000 ? Math.max(Math.abs(x), Math.abs(z)) <= half-1100 : Math.hypot(x,z) <= 30900;
}

export function checkArrival(spawn: Spawn, ground: Support, half = 32000, minY = -8000, maxY = 24000) {
  const origin = ground.height(spawn.x, spawn.z, spawn.floor);
  const spots = places(spawn).map(({ x, z }, i) => {
    const y = i ? ground.height(x, z, spawn.floor) : origin;
    let issue = "";
    if (!withinWalkArea(x,z,half)) issue = "Outside walking area";
    else if (!Number.isFinite(y) || y <= minY) issue = "Missing ground";
    else if (ground.water(x, z) > y) issue = "Under water";
    else if (
      Math.abs(y - origin) > 450 ||
      footprint.some(([dx, dz]) => {
        const h = ground.height(x + dx, z + dz, spawn.floor);
        return !Number.isFinite(h) || Math.abs(y - h) > 450;
      })
    )
      issue = "Drop or steep slope";
    else if (y > maxY - 2000 || !ground.clear(x, y, z)) issue = "Blocked or low ceiling";
    return { x, y, z, issue };
  });
  const count = spots.filter((p) => !p.issue).length;
  const index = spots.findIndex((p) => p.issue);
  const message = count + "/8 clear" + (index < 0 ? "" : " · Place " + (index + 1) + " · " + spots[index].issue);
  return { spots, count, message, ok: index < 0 };
}
export type ArrivalCheck = ReturnType<typeof checkArrival>;
