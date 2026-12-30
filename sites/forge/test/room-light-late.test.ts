// A room's light that comes late, is lost on the way or can't come: every order that once left a room black, made on purpose.
import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { roomDaylight } from "../../../trials/forge-room-scene.mjs";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { cantDraw } from "../src/cant-draw.js";
import type { Workshop } from "../src/fx.js";
import { checked } from "../src/library.js";
import { roomBounce, roomBoxes } from "../src/room-bounce.js";
import { RoomDaylightStop } from "../src/room-daylight-stop.js";
import type { RoomJob } from "../src/room-depth.js";
import { RoomRaster } from "../src/room-raster.js";

afterEach(() => vi.unstubAllGlobals());
const dark = .041;

/** `missing`: how many workers can't be started. `tick`: ms that pass each time somebody looks at the clock. */
function room({ missing = 0, tick = 0, probes = false } = {}) {
  const model = new T.Group(), b = new Blockout(new T.Scene(), model, groundMaterial());
  b.apply(checked(roomDaylight(75, true)).studio!);
  // With the probes on, light comes back from the walls by them, and the room has its lamps' and its sun's shadows only.
  b.coatings.shade.probes.here = probes;
  const rooms = b.coatings.shade.rooms, fx = { fixtures: new Map(), list: [] } as unknown as Workshop, eye = new T.Vector3(1, 1.7, 1);
  let now = 0, started = 0;
  type Hand = { job: RoomJob; answer: () => void };
  const asked: Hand[] = [];
  vi.stubGlobal("performance", { now: () => (now += tick) });
  vi.stubGlobal("document", { baseURI: "file:///" });
  vi.stubGlobal("Worker", class {
    onmessage!: (event: unknown) => void; onerror!: () => void;
    raster = new RoomRaster(); shapes: ReturnType<typeof roomBoxes> = [];
    constructor() { if (started++ < missing) throw Error("not here"); }
    postMessage(job: RoomJob) {
      asked.push({ job, answer: () => { if (job.boxes) this.shapes = roomBoxes(job.boxes, job.colors); this.onmessage({ data: { ...this.raster.draw(job), bounce: job.bounce && roomBounce(job, this.shapes) } }); } });
    }
    terminate() {}
  });
  const stop = new RoomDaylightStop(b, 180);
  const frames = (ms: number) => { for (let t = 0; t < ms; t += 20) { now += 20; if (rooms.running) rooms.render(b, fx, eye, model); stop.poll(); } };
  return { b, rooms, stop, eye, asked, frames, started: () => started,
    /** What a closed room keeps of the sky's light by itself. */
    kept: () => (b.coatings.shade as unknown as { amount: T.Vector3 }).amount.z,
    lit: () => rooms.uniforms.fgRoomOn.value && rooms.uniforms.fgRoomIndirect.value !== probes && rooms.uniforms.fgRoomFade.value === 1 };
}

it("has plain light while the light is on its way, takes it five seconds late, and is then as it was", () => {
  const r = room();
  expect(r.kept()).toBe(dark);
  r.stop.toggle(); r.frames(5000);
  expect(r.stop.poll()).toBe("pending");
  expect(r.kept()).toBeCloseTo(.8);
  expect(r.lit()).toBe(false);
  r.asked[0].answer(); r.frames(1500);
  expect([r.stop.poll(), r.lit(), r.asked.length]).toEqual(["ready", true, 1]);
  expect(r.kept()).toBe(dark);
});

it("comes the same way where the probes bring the light back from the walls", () => {
  const r = room({ probes: true });
  r.stop.toggle(); r.frames(5000);
  expect([r.stop.poll(), r.lit()]).toEqual(["pending", false]); expect(r.kept()).toBeCloseTo(.8);
  expect(r.asked[0].job.bounce).toBeUndefined();
  r.asked[0].answer(); r.frames(1500);
  expect([r.stop.poll(), r.lit(), r.asked.length, r.kept()]).toEqual(["ready", true, 1, dark]);
});

it("asks another worker when an answer was lost, and hears nothing of the first any more", () => {
  const r = room();
  r.stop.toggle(); r.frames(7000);
  expect(r.started()).toBe(1);
  r.frames(4000);
  expect([r.started(), r.asked.length]).toEqual([2, 2]);
  expect(r.asked[1].job.boxes?.length).toBe(r.asked[0].job.boxes?.length);
  expect(r.kept()).toBeCloseTo(.8);
  r.asked[0].answer(); r.frames(200);
  expect(r.lit()).toBe(false);
  r.asked[1].answer(); r.frames(1500);
  expect([r.stop.poll(), r.lit(), r.kept()]).toEqual(["ready", true, dark]);
});

it("doesn't count the time a page was asleep", () => {
  const r = room();
  r.stop.toggle(); r.frames(1000);
  const jump = performance.now;
  vi.stubGlobal("performance", { now: () => jump() + 3600000 });
  r.frames(1000);
  expect(r.started()).toBe(1);
  r.asked[0].answer(); r.frames(1500);
  expect(r.lit()).toBe(true);
});

it("tries again when the worker can't be started, and keeps plain light if it never can", () => {
  const once = room({ missing: 1 });
  once.stop.toggle(); once.frames(1000);
  expect([once.rooms.failed, once.rooms.trying, once.stop.poll()]).toEqual([true, true, "pending"]);
  expect(once.kept()).toBeCloseTo(.8);
  once.frames(1500); once.asked[0].answer(); once.frames(1500);
  expect([once.lit(), once.stop.poll(), once.kept()]).toEqual([true, "ready", dark]);
  const never = room({ missing: Infinity });
  never.stop.toggle(); never.frames(60000);
  expect([never.started(), never.rooms.trying, never.stop.poll()]).toEqual([4, false, "fallback"]);
  expect(never.kept()).toBeCloseTo(.8);
  never.stop.reset();
  expect(never.kept()).toBe(dark);
});

it("comes on a device that is over its time in every picture", () => {
  const r = room({ tick: .5 });
  r.stop.toggle(); r.frames(3000);
  expect(r.asked).toHaveLength(1);
  r.asked[0].answer(); r.frames(3000);
  expect([r.lit(), r.kept()]).toEqual([true, dark]);
});

it("waits for the walls' programs, however long they take", () => {
  const r = room();
  let carried = false;
  r.rooms.carried = () => carried;
  r.stop.toggle(); r.frames(500); r.asked[0].answer(); r.frames(20000);
  expect([r.stop.poll(), r.started()]).toEqual(["pending", 1]);
  expect(r.kept()).toBeCloseTo(.8);
  carried = true; r.frames(1500);
  expect([r.stop.poll(), r.lit(), r.kept()]).toEqual(["ready", true, dark]);
});

it("is ready once the visitor stands in the room, also when the light was first asked for from outside", () => {
  const r = room();
  r.eye.set(40, 1.7, 40);
  r.stop.toggle(); r.frames(500); r.asked[0].answer(); r.frames(1500);
  expect(r.asked[0].job.interior).toBeUndefined();
  expect(r.stop.poll()).toBe("pending");
  r.eye.set(1, 1.7, 1); r.frames(500); r.asked.at(-1)!.answer(); r.frames(1500);
  expect([r.stop.poll(), r.lit()]).toEqual(["ready", true]);
});

it("drops the answer to an older question and takes the one to the newest", () => {
  const r = room();
  r.rooms.enabled = r.rooms.bounce = true; r.frames(500);
  r.b.apply({ ...r.b.state, blocks: r.b.state.blocks.map((p, i) => (i ? p : { ...p, h: p.h + 200 })) }); r.frames(500);
  r.asked[0].answer(); r.frames(500);
  expect(r.lit()).toBe(false);
  expect(r.kept()).toBeCloseTo(.8);
  expect(r.asked).toHaveLength(2);
  r.asked[1].answer(); r.frames(1500);
  expect([r.lit(), r.kept()]).toEqual([true, dark]);
});

it("keeps plain light where the graphics chip can't draw it, until somebody switches it off", () => {
  const r = room(), { rooms, programs } = r.b.coatings.shade;
  cantDraw({ blockout: r.b, previewMode: { lighting: "off" } } as unknown as Parameters<typeof cantDraw>[0], () => {}, () => {});
  rooms.enabled = rooms.bounce = true;
  for (const heard of programs.declined) heard(["rooms"]);
  expect([rooms.enabled, rooms.bounce, rooms.running]).toEqual([false, false, false]);
  expect(r.kept()).toBeCloseTo(.8);
  rooms.enabled = false;
  expect(r.kept()).toBe(dark);
});

it("leaves a room dark where nobody asked for the light, and in a world without air", () => {
  const r = room();
  r.rooms.enabled = r.rooms.bounce = true; r.frames(100);
  expect(r.kept()).toBeCloseTo(.8);
  r.rooms.enabled = r.rooms.bounce = false;
  expect(r.kept()).toBe(dark);
  r.rooms.enabled = r.rooms.bounce = true;
  r.b.apply({ ...r.b.state, atmosphere: { ...r.b.state.atmosphere!, space: true } }); r.frames(100);
  expect(r.kept()).toBe(dark);
});
