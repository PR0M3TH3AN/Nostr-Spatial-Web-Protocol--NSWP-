import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { bakeMask, type MaskJob, type MaskRoom } from "../src/room-mask-bake.js";
import { maskBetween, maskDark, maskLive, RoomMask } from "../src/room-mask.js";
import type { Blockout } from "../src/blockout.js";
import type { RoomLamp } from "../src/room-depth.js";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
const pitch = .1, box = (x: number, y: number, z: number, w: number, h: number, d: number) => [x, y, z, w, h, d, 1, 0];
// 4 x 3 x 4 m, 10 cm walls, a wall across half of the next room's side, and a table-high block in the middle.
const shell = [...box(0, -.05, 0, 2.1, .05, 2.1), ...box(0, 3.05, 0, 2.1, .05, 2.1), ...box(-2.05, 1.5, 0, .05, 1.5, 2.1), ...box(2.05, 1.5, 0, .05, 1.5, 2.1),
  ...box(0, 1.5, -2.05, 2, 1.5, .05), ...box(0, 1.5, 2.05, 2, 1.5, .05), ...box(0, .8, 0, .3, .1, .3)];
const room: MaskRoom = { min: [-2.2, -.1, -2.2], cells: [44, 32, 44], rim: 2 };
const job = (over: Partial<MaskJob> = {}): MaskJob => ({ mask: 1, pitch, rooms: [room], boxes: Float32Array.from(shell), structureCount: shell.length / 8, still: new Float32Array(),
  lamps: [[0, 2.6, 0, 8]], powers: [10], ...over });
const read = (r: ReturnType<typeof bakeMask>, x: number, y: number, z: number, channel = 0, bank = 0) => {
  const [W, H] = r.size, [i, j, k] = [x, y, z].map((v, a) => Math.floor((v - room.min[a]!) / pitch)) as [number, number, number];
  return r.data[4 * (i + W * (j + H * (k + bank * room.cells[2]))) + channel];
};

it("keeps a lamp's shadow under what stands below it and light beside it", () => {
  const r = bakeMask(job());
  expect(r.pages).toEqual([{ z: 0, lamps: [0], over: [] }]);
  expect(read(r, 0, .15, 0)).toBe(0);
  expect(read(r, 1.5, .15, 1.5)).toBe(255);
  // Its edge falls between dark and light, not in one step.
  const row = Array.from({ length: 16 }, (_, i) => read(r, .05 + i * .1, .15, 0)!);
  expect(row.some(v => v > 0 && v < 255)).toBe(true);
  expect(row.every((v, i) => !i || v >= row[i - 1]!)).toBe(true);
});

it("bakes a lamp that is off, puts one behind a wall last, and puts a fifth into the second bank", () => {
  const lamps: RoomLamp[] = [[0, 2.6, 0, 8], [6, 1.5, 0, 20], [1.8, 2, 0, 8], [-1.8, 2, 0, 8], [0, 2, 1.8, 8], [0, 2, -1.8, 8]];
  const r = bakeMask(job({ lamps, powers: [0, 50, 9, 8, 7, 6] })), page = r.pages[0]!;
  expect(page.lamps.slice(0, 5).sort()).toEqual([0, 2, 3, 4, 5]);
  expect(page.lamps[5]).toBe(1);
  expect(page.over).toEqual([]);
  expect(r.size[2]).toBe(2 * room.cells[2]);
  expect(read(r, 1.5, 1.5, 1.5, 0, 1)).toBe(255);
});

it("fades evenly towards furniture, so that a surface just inside its box shows no steps", () => {
  const r = bakeMask(job({ still: Float32Array.from(box(1.2, .5, 0, .43, .5, .5)) }));
  // The box's side towards the lamp lies at x = .77, two hundredths past the middle of a cell.
  expect(read(r, .65, .65, 0)).toBe(255);
  expect(read(r, .75, .65, 0)).toBeGreaterThan(30);
  expect(read(r, .75, .65, 0)).toBeLessThan(150);
  expect(read(r, 1.15, .65, 0)).toBe(0);
});

it("counts a moving box only where it can stand between the bulb and the room", () => {
  const lamp = [6, 1.5, 0], at = (x: number, z: number) => box(x, 1, z, .4, 1, .05);
  expect(maskBetween(lamp, room, pitch, at(4, 0))).toBe(true);
  expect(maskBetween(lamp, room, pitch, at(4, 3))).toBe(false);
  expect(maskBetween(lamp, room, pitch, at(8, 0))).toBe(false);
  expect(maskBetween(lamp, room, pitch, box(4, 9, 0, .4, 1, .4))).toBe(false);
});

it("goes live for a lamp that moved, for a crowd and for a changed room, and bakes that again", () => {
  const posted: MaskJob[] = [];
  let answer: (() => void) | undefined;
  const mask = new RoomMask(() => {
    const worker = { postMessage(j: MaskJob) { posted.push(j); answer = () => worker.onmessage({ data: { mask: j.mask, size: [4, 4, 4], data: new Uint8Array(256), pages: j.rooms.map(() => ({ z: 0, lamps: [1], over: [2] })), rays: 1, ms: 1 } }); }, terminate() {} } as unknown as Worker & { onmessage: (e: unknown) => void };
    return worker;
  });
  const point = (x: number) => ({ position: new T.Vector3(x, 2, 0), visible: true }), fixture = { x: 0, y: 0, z: 0, color: 0, power: 5, range: 6000 };
  const b = { structureRevision: 1, roomPoints: [point(0), point(1), point(2)], roomFixtures: [fixture, fixture, fixture],
    state: { blocks: [{ type: "room", x: -2000, y: 0, z: -2000, w: 4000, h: 3000, d: 4000 }] } } as unknown as Blockout;
  const eye = new T.Vector3(0, 1.6, 0), rows = Float32Array.from(shell), frame = (moving: number[] = []) => mask.update(b, eye, rows, 7, [], moving);
  frame();
  expect(posted).toHaveLength(0);
  mask.wanted = true;
  frame(); frame();
  expect(posted).toHaveLength(1);
  expect(mask.ready).toBe(false);
  answer!(); frame();
  expect(mask.ready).toBe(true);
  const bulbs = b.roomPoints.map((p): RoomLamp => [...p.position.toArray(), 6]);
  mask.slots([0, 1, 2, -1], bulbs);
  // The first never reaches the room, the second has a channel, the third found none, and nothing hangs in the last slot.
  expect(Array.from(mask.uniforms.fgMaskSlots.value.slice(0, 4))).toEqual([maskDark, 0, maskLive, maskLive]);
  bulbs[1] = [1.2, 2, 0, 6];
  mask.slots([0, 1, 2, -1], bulbs);
  expect(mask.uniforms.fgMaskSlots.value[1]).toBe(maskLive);
  frame(Array.from({ length: 5 }, () => box(.5, 1, 0, .1, .5, .1)).flat());
  expect(mask.ready).toBe(false);
  frame(box(.5, 1, 0, .1, .5, .1));
  expect(mask.ready).toBe(true);
  expect(mask.uniforms.fgMaskBodies.value[0]).toBe(1);
  (b.roomPoints[1] as { position: T.Vector3 }).position.x = 1.5;
  frame();
  expect(mask.ready).toBe(false);
  expect(posted).toHaveLength(2);
});

it("changes the shader only in the guard room's tour stop", async () => {
  const pars = async (search?: string) => {
    vi.resetModules();
    vi.unstubAllGlobals();
    if (search !== undefined) { vi.stubGlobal("__questTour", true); vi.stubGlobal("location", { pathname: "/", search }); }
    return (await import("../src/room-light.js")).roomLightPars.includes("fgMaskMap");
  };
  expect(await pars()).toBe(false);
  expect(await pars("?tour=cabin")).toBe(false);
  expect(await pars("?tour=guard")).toBe(false);
  expect(await pars("?tour=guard&light=old")).toBe(true);
});

it("opens the guard room with its evening and close-up walls, and without them only where the address says so", async () => {
  const opens = async (search: string) => {
    vi.resetModules();
    vi.unstubAllGlobals();
    vi.stubGlobal("__questTour", true); vi.stubGlobal("location", { pathname: "/", search });
    const { roomPlace, roomExtras, roomLightPars } = await import("../src/room-light.js"), { roomDisplay } = await import("../src/studio-limits.js"), { placePars } = await import("../src/place-light.js");
    return [roomPlace, roomExtras, roomLightPars === placePars, roomDisplay];
  };
  expect(await opens("?tour=guard")).toEqual([true, true, true, true]);
  // The same room and the same finished light, for a trial that switches things on by itself.
  expect(await opens("?tour=guard&extras=off")).toEqual([true, false, true, true]);
  expect(await opens("?tour=guard&costs=1")).toEqual(await opens("?tour=guard"));
  expect(await opens("?tour=guard&light=old")).toEqual([false, false, false, true]);
  expect(await opens("?tour=cabin&extras=off")).toEqual([false, false, false, false]);
  for (const how of ["", "&extras=off", "&costs=1", "&light=old"]) expect(await opens("?tour=guard" + how + "&outside=all")).toEqual(await opens("?tour=guard" + how));
  vi.unstubAllGlobals();
});
