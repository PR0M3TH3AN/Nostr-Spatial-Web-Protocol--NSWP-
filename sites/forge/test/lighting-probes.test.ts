import { expect, it, vi } from "vitest";
import { EditorPreview, lightLabel } from "../src/editor-preview.js";
import { ProbeSolver } from "../src/probe-solve.js";
import { spacing, type Box, type RGB } from "../src/probe-grid.js";
import { across, high, sites, bytes, byteOf, carryOver, fieldAt, neutral, sight, siteAt, stepOf, wallSize, type Light, type ProbeAnswer, type ProbeJob } from "../src/probe-field.js";
import { Wrist } from "../src/wrist.js";
import type { Forge } from "../src/forge.js";
import { Group, PerspectiveCamera } from "three";
import { AirVolume, deep, tall, wide } from "../src/air-volume.js";
import { LightingProbes } from "../src/lighting-probes.js";
import type { Blockout } from "../src/blockout.js";

type Scene = { at?: [number, number, number]; ground?: number; shapes?: Box[] } & Partial<Light>;
const floor: Box = { x: 0, y: -.1, z: 0, w: 22, h: .1, d: 22, c: 1, s: 0, tint: [1, 0, 0] };
const box = (more: Partial<Box>): Box => ({ ...floor, ...more });
const packed = (shapes: Box[]) => Float32Array.from(shapes.flatMap(b => [b.x, b.y, b.z, b.w, b.h, b.d, b.c, b.s, ...b.tint]));
const job = ({ at = [0, 0, 0], ground = NaN, shapes = [], ...light }: Scene, id = 1): ProbeJob => ({ probes: fieldAt(...at, 1), id, heights: new Float32Array(2 * across * across).fill(ground), walls: packed(shapes),
  light: { sun: [2, 2, 2], axis: [0, 1, 0], sky: [0, 0, 0], terrain: [0, 1, 0], lamps: [], ...light } });
/** The place half a step off the middle of a grid, on every side. */
const middle = across / 2 + across * (high / 2 + high * across / 2);
const lobe = (data: Uint8Array, side: number, i = middle, level = 0) => Array.from(data.slice(byteOf(level, side, i), byteOf(level, side, i) + 4));
const ask = (s: Scene, side: number, i = middle, level = 0) => lobe(new ProbeSolver().solve(job(s)).data, side, i, level);
const UP = 2, DOWN = 3, LEFT = 1, RIGHT = 0;

it("keeps every place on a lattice that stands still, so that a step changes nothing but the edge", () => {
  expect([1, .2, .05, .02].map(s => spacing(s, 0, 0))).toEqual([1, 2, 4, 8]);
  expect([wallSize, bytes]).toEqual([11, 4 * 2 * 7 * sites]);
  const a = fieldAt(.2, 1.6, .4, 1), b = fieldAt(1.2, 1.6, .4, 1);
  expect(siteAt(a, 0, middle)).toEqual([.5, 2.5, .5]); expect(siteAt(a, 1, middle)).toEqual([2, 2, 2]);
  expect(siteAt(b, 0, middle - 1)).toEqual(siteAt(a, 0, middle)); expect(b.far).toEqual(a.far);
  const shapes = [floor, box({ x: 3, y: 1.5, w: .1, h: 1.5, d: 4 })], lamps = [{ x: 1, y: 2, z: 0, range: 9, rgb: [9, 9, 9] as RGB }], solver = new ProbeSolver();
  const first = solver.solve(job({ at: [.2, 1.6, .4], shapes, lamps })), again = job({ at: [1.2, 1.6, .4], shapes, lamps }, 2); delete again.walls;
  const next = solver.solve(again), afresh = new ProbeSolver().solve(job({ at: [1.2, 1.6, .4], shapes, lamps }));
  // Only the row that came into reach is reckoned, and the answer is what a fresh one would be.
  expect([first.fresh, next.fresh]).toEqual([2 * sites, across * high]); expect(next.data).toEqual(afresh.data);
  for (let side = 0; side < 6; side++) expect(lobe(next.data, side, middle - 1)).toEqual(lobe(first.data, side));
});

it("changes nothing in open land, by day, by night and on a hill", () => {
  for (const [sun, sky, y] of [[2, .8, 0], [0, .1, 0], [2, .8, 300], [2, .8, -100]] as const) {
    const { data } = new ProbeSolver().solve(job({ at: [0, y, 0], ground: y, sun: [sun, sun, sun], sky: [sky, sky, sky] })), none = neutral();
    for (let level = 0; level < 2; level++) for (let i = 0; i < sites; i += 37) {
      const at = siteAt(fieldAt(0, y, 0, 1), level, i), deep = at[1] <= y - 2 * stepOf(fieldAt(0, y, 0, 1), level);
      // A place in the soil sees nothing itself. The first two below the ground repeat what the open air above them says, and deeper ones say nothing.
      if (at[1] <= y) { const k = byteOf(level, 6, i); expect([data[k], data[k + 1]! & 127, data[k + 2], data[k + 3]! & 127]).toEqual([0, 0, 0, 0]); }
      for (let side = 0; side < 6; side++) expect(lobe(data, side, i, level)).toEqual(deep ? [0, 0, 0, 0] : lobe(none, side, i, level));
    }
  }
});

it("marks a cell that open land runs through as one the chip may blend, and as one with nothing to say", () => {
  const f = fieldAt(0, 0, 0, 1), data = new ProbeSolver().solve(job({ ground: 0, sun: [2, 2, 2], sky: [.8, .8, .8] })).data, walled = new ProbeSolver().solve(job({ ground: 0, shapes: [box({ y: 2, w: .1, h: 4, d: 20 })] })).data;
  // The place straight below the ground, the same one two further down, and a cell with a wall across it.
  const under = middle - across * Math.ceil(siteAt(f, 0, middle)[1]), mark = (d: Uint8Array, i: number) => { const k = byteOf(0, 6, i); return [d[k + 1]! >> 7, d[k + 3]! >> 7]; };
  expect(siteAt(f, 0, under)[1]).toBeLessThan(0); expect(siteAt(f, 0, under + across)[1]).toBeGreaterThan(0);
  expect(mark(data, under)).toEqual([1, 1]); expect(mark(data, under - 2 * across)).toEqual([0, 0]);
  expect(mark(walled, middle - 1)).toEqual([0, 0]);
  // To whoever takes over from this field, soil is still no place.
  const next = neutral(); carryOver(f, data, f, next);
  expect(lobe(next, UP, under)).toEqual([0, 0, 0, 255]);
});

it("throws back the colour of a floor, only toward what faces it, and shades what a roof covers", () => {
  const [red, green, blue, open] = ask({ shapes: [floor] }, DOWN);
  expect(red).toBeGreaterThan(100); expect([green, blue, open]).toEqual([0, 0, 0]);
  expect(ask({ shapes: [floor] }, UP)).toEqual([0, 0, 0, 255]);
  const roofed = [floor, box({ y: 2.5 })];
  expect(ask({ shapes: roofed }, DOWN).slice(0, 3)).toEqual([0, 0, 0]); expect(ask({ shapes: roofed }, UP)[3]).toBeLessThan(40);
  // A place in the roof itself is none.
  expect(ask({ shapes: roofed }, UP, middle + 2 * across)).toEqual([0, 0, 0, 0]);
  // A wall takes nothing from its own outer face, which looks away from it.
  const wall = [box({ x: 1.2, y: 2, w: .1, h: 4, d: 20 })];
  expect(ask({ shapes: wall }, LEFT)[3]).toBe(255); expect(ask({ shapes: wall }, RIGHT)[3]).toBeLessThan(90);
});

it("lights a cellar under the land like any room, and nothing that is buried", () => {
  // Four metres of soil over a closed room, whose walls throw back what its lamp gives.
  const room = [box({ y: 0, w: 4, d: 4 }), box({ y: 3.4, w: 4, d: 4 }), box({ x: 4, y: 1.7, w: .1, h: 1.8, d: 4 }), box({ x: -4, y: 1.7, w: .1, h: 1.8, d: 4 }), box({ z: 4, y: 1.7, w: 4, h: 1.8, d: .1 }), box({ z: -4, y: 1.7, w: 4, h: 1.8, d: .1 })];
  const lamp = { x: 1, y: 2, z: 1, range: 9, rgb: [9, 9, 9] as RGB }, none: RGB = [0, 0, 0], below = { ground: 7.5, sun: none, lamps: [lamp] };
  const up = ask({ shapes: room, sun: none, lamps: [lamp] }, UP), under = ask({ shapes: room, ...below }, UP);
  expect(under[0]).toBeGreaterThan(40); expect(under).toEqual(up);
  // No ceiling, no room.
  expect(ask({ shapes: [floor], ...below }, UP)).toEqual([0, 0, 0, 0]);
});

it("keeps a lamp's light behind a wall, turned or not, and within the lamp's range", () => {
  const lamp = { x: 3, y: 2, z: .5, range: 8, rgb: [16, 16, 16] as RGB }, none: RGB = [0, 0, 0];
  expect(ask({ shapes: [floor], sun: none, lamps: [lamp] }, DOWN)[0]).toBeGreaterThan(0);
  expect(ask({ shapes: [floor, box({ x: 2, y: 1.5, h: 2, d: .1, s: 1, c: 0 })], sun: none, lamps: [lamp] }, DOWN)[0]).toBe(0);
  expect(ask({ shapes: [floor], sun: none, lamps: [{ ...lamp, range: 1 }] }, DOWN)[0]).toBe(0);
});

it("says how far each place sees, and where the chip may blend by itself", () => {
  const { data } = new ProbeSolver().solve(job({ shapes: [box({ x: 1.05, y: 0, w: .1, h: 8, d: 8 })] })), word = (i: number, side: 0 | 1) => { const k = byteOf(0, 6, i) + 2 * side; return data[k]! + 256 * data[k + 1]!; };
  // From x=.5 to the wall's face at .95.
  expect(word(middle, 0) & 31).toBe(Math.floor(.45 * sight)); expect(word(middle, 1) & 31).toBe(31);
  expect([word(middle, 0) >> 15, word(middle - 3, 0) >> 15]).toEqual([0, 1]);
  // A spot asks places up to a step and a quarter away.
  expect(30 / sight).toBeGreaterThanOrEqual(1.25);
});

it("counts the day that comes in at a window, and gives none of it to a closed room or to open land", () => {
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number) => box({ x, y, z, w, h, d, tint: [.5, .45, .4] });
  const shell = [wall(-3.1, 1, 0, .1, 1.6, 3.2), wall(3.1, 1, 0, .1, 1.6, 3.2), wall(0, -.6, 0, 3.2, .1, 3.2), wall(0, 2.6, 0, 3.2, .1, 3.2), wall(0, 1, 3.1, 3.2, 1.6, .1)];
  const open = [...shell, wall(-2.1, 1, -3.1, 1.1, 1.6, .1), wall(2.1, 1, -3.1, 1.1, 1.6, .1)], shut = [...shell, wall(0, 1, -3.1, 3.2, 1.6, .1)];
  const day = { horizon: [1.6, 1.7, 1.8], zenith: [1, 1.2, 1.4], soil: [.9, .8, .7] } as const, light = { ground: -1, sun: [0, 0, 0], sky: [.5, .7, .9], terrain: [.3, .4, .2] } as const;
  const both = (shapes: Box[], more: object = {}) => [{}, { day }].map((d) => new ProbeSolver().solve(job({ ...light, ...d, ...more, shapes } as Scene)).data);
  const [without, lit] = both(open), at = (data: Uint8Array, side: number) => Math.max(...lobe(data, side).slice(0, 3)) / 255;
  // What faces the window has the most, the ceiling and the wall beside the window have some.
  for (const side of [LEFT + 4, UP, DOWN, RIGHT, LEFT]) expect(at(lit!, side) ** 2 - at(without!, side) ** 2).toBeGreaterThan(.02);
  expect(at(lit!, LEFT + 4)).toBeGreaterThan(at(lit!, LEFT + 3));
  const inside = (data: Uint8Array) => Array.from({ length: sites }, (_, i) => i).filter((i) => { const [x, y, z] = siteAt(fieldAt(0, 0, 0, 1), 0, i); return Math.abs(x) < 3 && Math.abs(z) < 3 && y > -.5 && y < 2.5; }).flatMap((i) => [0, 1, 2, 3, 4, 5].flatMap((s) => lobe(data, s, i)));
  const [dark, still] = both(shut); expect(inside(still!)).toEqual(inside(dark!));
  const [plain, same] = both([floor], { ground: -.2 }); expect(same).toEqual(plain);
});

it("goes on from what the last field said of the same spots", () => {
  const a = fieldAt(0, 0, 0, 1), b = fieldAt(1, 0, 0, 1), was = new ProbeSolver().solve(job({ shapes: [floor] })).data, next = carryOver(a, was, b, new Uint8Array(bytes));
  expect(lobe(next, DOWN, middle - 1)).toEqual(lobe(was, DOWN));
  // New at the edge: the wide grid's word. Far from both: as if there were none.
  expect(lobe(next, DOWN, middle + 7)[0]).toBeGreaterThan(0);
  expect(lobe(carryOver(a, was, fieldAt(500, 0, 0, 1), new Uint8Array(bytes)), DOWN)).toEqual([0, 0, 0, 255]);
});

it("offers wrist diagnostics without changing the active brush or a saved setting",()=>{
  const p=new EditorPreview();
  const f={panel:"terrain",inXR:true,playing:false,mode:"add",previewMode:p,refreshActions:vi.fn()};
  const wrist=new Wrist(f as unknown as Forge);
  const actions=wrist.shortcuts([],()=>false);
  const action=(id:string)=>actions.find(a=>a.id==="arm-"+id)!;
  action("preview").act();
  expect(action("probe-pitch").hidden?.()).toBe(true);
  action("indirect-resolution").act();
  expect(p.lighting).toBe("resolution");
  action("preview").act();
  expect(action("probe-pitch").hidden?.()).toBe(false);
  action("probe-pitch").act();
  expect(lightLabel(p,"pitch")).toBe("Spacing · 1 m");
  action("probe-step").act();
  expect(p.lightFrozen).toBe(true);
  action("preview-game").act();
  expect([p.lighting,p.lightFrozen,p.lightPitch,f.mode]).toEqual(["off",false,0,"add"]);
});

it("is on in play and in the editor without a word, eases every change in, and goes only by the visitor's own choice", () => {
  let time = 1;
  const now = vi.spyOn(performance, "now").mockImplementation(() => time), workers: FakeWorker[] = [];
  class FakeWorker {
    solver = new ProbeSolver();
    constructor() { workers.push(this); }
    postMessage = vi.fn((_: ProbeJob) => {});
    terminate = vi.fn();
    onmessage?: (event: { data: ProbeAnswer }) => void;
    reply() { this.onmessage!({ data: this.solver.solve(this.postMessage.mock.lastCall![0]) }); }
  }
  vi.stubGlobal("Worker", FakeWorker); vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  try {
    const p = new EditorPreview(), group = new Group(), camera = new PerspectiveCamera(), probes = new LightingProbes(new AirVolume()), on = () => probes.uniforms.fgProbeEye.value.w;
    const b = { state: {}, terrainRevision: 1, water: { pressure: 0 }, coatings: { shade: { contacts: { sources: [] } } }, soil: vi.fn(() => 0) };
    const render = (n = 20, playing = false, meshes = 1) => { for (let i = 0; i < n; i++) { time += 20; probes.render(p, b as unknown as Blockout, group, camera, playing, false, undefined, meshes); probes.end(); } };
    expect([p.lighting, probes.asked]).toEqual(["off", true]);
    render(); expect([workers.length, on()]).toEqual([1, 0]);
    workers[0]!.reply(); render(1); expect(on()).toBe(1);
    // The land changed: what is drawn stays until the new answer is there.
    time += 20; b.terrainRevision++; render(); expect([workers[0]!.postMessage.mock.calls.length, on()]).toEqual([2, 1]);
    expect(workers[0]!.postMessage.mock.lastCall![0].walls).toBeUndefined();
    workers[0]!.reply(); render(1); expect(workers[0]!.terminate).not.toHaveBeenCalled();
    // Nothing new: nothing asked.
    time += 900; render(150); expect(workers[0]!.postMessage).toHaveBeenCalledTimes(2); expect(probes.resting()).toBe(true);
    // A step asks at once.
    group.position.x = -1; group.updateMatrixWorld(); time += 20; render(20, true); expect(workers[0]!.postMessage).toHaveBeenCalledTimes(3);
    workers[0]!.reply(); render(1, true); expect(probes.uniforms.fgProbeNear.value.x).toBe(1);
    // Neutral light shows none of it, and it is there again right after.
    p.choose("neutral"); render(1); expect(on()).toBe(0); p.choose("game"); render(1); expect(on()).toBe(1);
    p.choose("game", "validity"); render(1); expect(on()).toBe(1); expect(probes.end()).toBeUndefined(); expect(group.getObjectByName("forge-light-probes")).toBeDefined(); p.choose("game");
    probes.here = false; render(1); expect([on(), probes.asked, workers[0]!.terminate.mock.calls.length]).toEqual([0, false, 1]);
    probes.here = true; render(); expect(workers.length).toBe(2);
  } finally { now.mockRestore(); vi.unstubAllGlobals(); }
});

it("tries again after its worker failed", () => {
  let time = 1;
  const now = vi.spyOn(performance, "now").mockImplementation(() => time), made: { onerror?: () => void }[] = [];
  vi.stubGlobal("Worker", class { constructor() { made.push(this); } onerror?: () => void; postMessage() {} terminate() {} }); vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  try {
    const probes = new LightingProbes(new AirVolume()), b = { state: {}, terrainRevision: 1, coatings: { shade: { contacts: { sources: [] } } }, soil: () => 0 }, group = new Group(), camera = new PerspectiveCamera(), p = new EditorPreview();
    const render = () => { for (let i = 0; i < 20; i++) probes.render(p, b as unknown as Blockout, group, camera, true, false); };
    render(); expect(made.length).toBe(1); made[0]!.onerror!(); render(); expect(made.length).toBe(1);
    time += 5000; render(); expect(made.length).toBe(2);
  } finally { now.mockRestore(); vi.unstubAllGlobals(); }
});

it("keeps both fields in one picture, and sends only the corner that changed", () => {
  const air = new AirVolume(), field = Uint8Array.from({ length: wide * tall * deep }, (_, i) => (i % wide + 3 * Math.floor(i / wide) + 7 * Math.floor(i / (wide * tall))) & 255), copy = vi.fn();
  const slabs = Uint8Array.from({ length: bytes }, (_, i) => i * 31 & 255), { data, width, height } = air.map.image as { data: Uint8Array; width: number; height: number };
  air.contacts(field); air.probes(slabs, { copyTextureToTexture: copy });
  const texel = (x: number, y: number, z: number) => 4 * (x + width * (y + height * z));
  for (const [x, y, z] of [[0, 0, 0], [5, 9, 31], [127, 63, 32], [40, 20, 64], [3, 3, 127]] as const) {
    const at = (l: number) => field[x + wide * (y + tall * l)], k = z >> 5;
    expect(data[texel(x, y, z - 32 * k) + k]).toBe(at(z));
    // The next layer stands right behind it in the same colour, so that the chip can blend the two.
    if (z < 127) expect(data[texel(x, y, z - 32 * k + 1) + k]).toBe(at(z + 1));
  }
  for (const [level, lobe, i] of [[0, 0, 0], [0, 6, 777], [1, 3, sites - 1]] as const) {
    const s = 7 * level + lobe, k = byteOf(level, lobe, i), t = texel(i % across + across * (s % 8), Math.floor(i / across) % high + high * (s >> 3), 33 + Math.floor(i / (across * high)));
    expect(data.slice(t, t + 4)).toEqual(slabs.slice(k, k + 4));
  }
  expect(copy.mock.calls[0]![3]).toEqual({ x: 0, y: 0, z: 33 }); expect(copy.mock.calls[0]![0].image).toMatchObject({ width: 128, height: 16, depth: 16 });
});
