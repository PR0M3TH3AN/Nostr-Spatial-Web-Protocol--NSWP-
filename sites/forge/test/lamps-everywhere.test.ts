import * as T from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orchard } from "../orchard.mjs";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Contacts } from "../src/contact.js";
import type { Workshop } from "../src/fx.js";
import { checked } from "../src/library.js";
import { clearance } from "../src/region-cover.js";
import { lampReaches, probeTracer } from "../src/probe-solve.js";
import { roomBoxes } from "../src/room-bounce.js";
import { roomLayout, roomStride, type RoomJob } from "../src/room-depth.js";
import { RoomRaster } from "../src/room-raster.js";
import { putModel } from "../src/studio-assets.js";
import { PlacedModels } from "../src/studio-instances.js";
import type { Block, Studio } from "../src/voxel/studio.js";

const jobs: RoomJob[] = [];
beforeEach(() => {
  jobs.length = 0;
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class {
    onmessage?: (e: { data: unknown }) => void;
    private raster = new RoomRaster();
    postMessage(job: RoomJob) { if (!("room" in job)) return; jobs.push(job); const data = this.raster.draw(job); queueMicrotask(() => this.onmessage?.({ data })); }
    terminate() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

function world(studio: Studio, models?: PlacedModels) {
  const group = new T.Group(), b = new Blockout(new T.Scene(), group, groundMaterial());
  b.apply(studio);
  const shade = b.coatings.shade, rooms = shade.rooms, fx = { fixtures: new Map(), list: studio.effects ?? [], models } as unknown as Workshop;
  // Nothing is drawn here, so its first programs are the right ones at once.
  const pictures = async (eye: T.Vector3) => { for (let i = 0; i < 40; i++) { b.viewer(eye); rooms.render(b, fx, eye, group); await new Promise((go) => setTimeout(go, 5)); } };
  return { b, shade, rooms, pictures };
}
/** How far from `from` the way is free, among rows of boxes as the worker has them. */
function meets(rows: ArrayLike<number>, from: T.Vector3, way: T.Vector3) {
  let best = Infinity;
  for (let i = 0; i < rows.length; i += roomStride) {
    const c = rows[i + 6]!, s = rows[i + 7]!, turn = (v: T.Vector3) => [v.x * c - v.z * s, v.y, v.x * s + v.z * c];
    const o = turn(new T.Vector3(from.x - rows[i]!, from.y - rows[i + 1]!, from.z - rows[i + 2]!)), d = turn(way);
    let near = 0, far = Infinity;
    for (let k = 0; k < 3; k++) { const a = (-rows[i + 3 + k]! - o[k]!) / d[k]!, z = (rows[i + 3 + k]! - o[k]!) / d[k]!; near = Math.max(near, Math.min(a, z)); far = Math.min(far, Math.max(a, z)); }
    if (near <= far) best = Math.min(best, near);
  }
  return best;
}
const cottage = () => checked(orchard()).studio!;

it("gives a lamp in a room drawn by hand its shadows, as in any other room", async () => {
  const s = cottage(), w = world(s), lamp = s.lights[0]!, at = new T.Vector3(lamp.x, lamp.y, lamp.z).multiplyScalar(.001);
  await w.pictures(at.clone().setY(6.4));
  expect(w.shade.programs.shown.rooms).toBe(true);
  expect(w.rooms.uniforms.fgRoomOn.value).toBe(true);
  expect(w.rooms.ready).toBe(true);
  // The wall behind it stands in its way: nothing of it reaches the meadow there.
  expect(meets(jobs[0]!.boxes!, at, new T.Vector3(0, -.12, -1).normalize())).toBeLessThan(6);
});

const slanted: Block = { type: "room", finish: "gray", windows: false, trim: false, roof: true, thickness: 200, x: -4000, y: 4000, z: -3000, w: 8000, d: 6000, h: 2800,
  frame: { angle: 2700, x: 1000, z: 500 }, sketch: { points: [[0, 1500], [3000, 0], [8000, 1000], [7000, 6000], [1000, 5200]], entrance: 2 } } as Block;
it.each([["the Orchard's cottage", () => cottage().blocks], ["a room of five slanted walls, turned", () => [slanted]]] as const)("sees %s in boxes where it is drawn", (_, blocks) => {
  const s = { ...cottage(), blocks: blocks(), lights: [] }, { b, shade } = world(s), room = s.blocks[0]!;
  const rows = shade.contacts.sources.flatMap(({ p, half, cos, sin }) => [...p.toArray(), ...half.toArray(), cos, sin]);
  const mesh: T.Vector3[][] = []; b.sketches.facets((p, q, r) => mesh.push([p.clone(), q.clone(), r.clone()]));
  const from = room === slanted ? new T.Vector3(1, 5.2, .5) : new T.Vector3((room.x + 3000) / 1000, room.y / 1000 + 1.4, (room.z + 3000) / 1000), hit = new T.Vector3();
  let same = 0, all = 0;
  for (let i = 0; i < 400; i++) {
    const y = 1 - 2 * (i + .5) / 400, a = i * 2.399963, way = new T.Vector3(Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a)), ray = new T.Ray(from, way);
    const drawn = Math.min(...mesh.map(([p, q, r]) => ray.intersectTriangle(p!, q!, r!, false, hit)?.distanceTo(from) ?? Infinity)), box = meets(rows, from, way);
    all++; if (drawn === box || Math.abs(drawn - box) < .02) same++;
  }
  // What is left are the panes' bars and frames, which stay out of it in every room.
  expect(same / all).toBeGreaterThan(.97);
});

it("prepares the same shade for it where a level is landed in the background", () => {
  const s = { ...cottage(), blocks: [...cottage().blocks, slanted] }, page = world(s).shade.contacts, worker = new Contacts();
  clearance(s, worker); worker.bake();
  expect(worker.sources).toHaveLength(page.sources.length);
  worker.sources.forEach((q, i) => { const p = page.sources[i]!; expect(q.p.distanceTo(p.p)).toBeLessThan(1e-4); expect(q.half.distanceTo(p.half)).toBeLessThan(1e-6); expect(q.cos).toBeCloseTo(p.cos); expect(q.sin).toBeCloseTo(p.sin); });
});

it("draws a bench into the shadows of a lamp out in the open, without a wall anywhere", async () => {
  const models = new PlacedModels(new T.Group());
  models.apply(putModel(undefined, { version: 1, next: 2, parts: [{ id: 1, shape: "Box", finish: "Iron", name: "Bench", x: 0, y: 200, z: 0, width: 1200, height: 400, depth: 400, yaw: 0 }] }, { x: 0, y: 4000, z: 0, scale: 100, yaw: 0 }), () => 4);
  const open = { ...cottage(), blocks: [], lights: [{ x: 0, y: 6000, z: 0, power: 20, range: 6000, color: 0xffffff }] }, w = world(open, models);
  expect(w.shade.contacts.sources).toHaveLength(0);
  expect(w.shade.programs.shown.rooms).toBe(true);
  await w.pictures(new T.Vector3(1, 5.6, 3));
  expect(w.rooms.uniforms.fgRoomOn.value).toBe(true);
  expect(w.rooms.ready).toBe(true);
  expect(meets(jobs.at(-1)!.gates, new T.Vector3(0, 6, 0), new T.Vector3(0, -1, 0))).toBeCloseTo(1.6, 1);
});

it("starts nothing where there is neither a wall nor a lamp, and says so", async () => {
  const w = world({ ...cottage(), blocks: [], lights: [] });
  await w.pictures(new T.Vector3(0, 5.6, 0));
  expect(w.shade.programs.shown.rooms).toBe(false);
  expect(jobs).toHaveLength(0);
  expect(w.rooms.serves(w.b)).toBe(false);
});

describe("the lantern by Bellwater's door", () => {
  // Its lamp sits in a block that is its glass, between a base and a cap, 40 cm before the wall. Centre, half size, no turn.
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) => [x, y, z, w, h, d, 1, 0], glass = box(5.43, 6.115, -10.12, .13, .185, .13);
  const cap = box(5.43, 6.35, -10.12, .21, .05, .21), base = box(5.43, 5.875, -10.12, .19, .055, .19), wall = box(6.5, 6.15, -10.6, 3, 1.7, .1), at: [number, number, number] = [5.43, 6.06, -10.12];
  /** What the middle of each side of the lamp's picture meets first: +X -X +Y -Y +Z -Z. */
  const sides = (rows: number[][], focus?: number) => {
    const { pixels } = new RoomRaster().draw({ room: 1, boxes: new Float32Array(rows.flat()), gates: [], lamps: [[...at, 4.2]], ...(focus !== undefined && { focus, staticRoom: true }) } as RoomJob), { start, size } = roomLayout(0, focus), mid = size >> 1;
    return [0, 1, 2, 3, 4, 5].map((f) => { const i = 4 * (start + (f * size + mid) * size + mid); return pixels[i]! === 255 ? Infinity : ((pixels[i]! & 63) * 256 + pixels[i + 1]!) / 512; });
  };

  it.each([["out in the open", undefined], ["in a room", 0]] as const)("shines through its own glass %s, and its cap, base and wall still stand in its way", (_, focus) => {
    const [right, left, up, down, front, back] = sides([glass, cap, base, wall], focus);
    expect([right, left, front]).toEqual([Infinity, Infinity, Infinity]);
    expect(up).toBeCloseTo(.24, 1); expect(down).toBeCloseTo(.13, 1); expect(back).toBeCloseTo(.38, 1);
  });

  it("gives its light back from the wall behind it, and not through that wall", () => {
    const trace = probeTracer(roomBoxes([glass, cap, base, wall].flat())), l = { x: at[0], y: at[1], z: at[2] };
    expect(lampReaches(trace, l, 5.9, 6.1, -10.498)).toBe(true);
    expect(lampReaches(trace, l, 5.9, 6.1, -10.8)).toBe(false);
    expect(lampReaches(trace, l, 5.43, 7.4, -10.12)).toBe(false);
  });
});
