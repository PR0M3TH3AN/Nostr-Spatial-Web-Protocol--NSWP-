import { expect, it, vi } from "vitest";
import { EditorPreview, lightLabel } from "../src/editor-preview.js";
import { ProbeSolver } from "../src/probe-solve.js";
import { spacing, type Box, type RGB } from "../src/probe-grid.js";
import { across, high, sites, bytes, byteOf, carryOver, fieldAt, neutral, siteAt, wallSize, type Light, type ProbeAnswer, type ProbeJob } from "../src/probe-field.js";
import { Wrist } from "../src/wrist.js";
import type { Forge } from "../src/forge.js";
import { Group, PerspectiveCamera } from "three";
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
    // Under the ground there is no place at all.
    for (let level = 0; level < 2; level++) for (let i = 0; i < sites; i += 37) for (let side = 0; side < 6; side++)
      expect(lobe(data, side, i, level)).toEqual(siteAt(fieldAt(0, y, 0, 1), level, i)[1] <= y ? [0, 0, 0, 0] : lobe(none, side, i, level));
  }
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

it("keeps a lamp's light behind a wall, turned or not, and within the lamp's range", () => {
  const lamp = { x: 3, y: 2, z: .5, range: 8, rgb: [16, 16, 16] as RGB }, none: RGB = [0, 0, 0];
  expect(ask({ shapes: [floor], sun: none, lamps: [lamp] }, DOWN)[0]).toBeGreaterThan(0);
  expect(ask({ shapes: [floor, box({ x: 2, y: 1.5, h: 2, d: .1, s: 1, c: 0 })], sun: none, lamps: [lamp] }, DOWN)[0]).toBe(0);
  expect(ask({ shapes: [floor], sun: none, lamps: [{ ...lamp, range: 1 }] }, DOWN)[0]).toBe(0);
});

it("says how far each place sees, and where the chip may blend by itself", () => {
  const { data } = new ProbeSolver().solve(job({ shapes: [box({ x: 1.05, y: 0, w: .1, h: 8, d: 8 })] })), word = (i: number, side: 0 | 1) => { const k = byteOf(0, 6, i) + 2 * side; return data[k]! + 256 * data[k + 1]!; };
  // From x=.5 to the wall's face at .95.
  expect(word(middle, 0) & 31).toBe(13); expect(word(middle, 1) & 31).toBe(31);
  expect([word(middle, 0) >> 15, word(middle - 3, 0) >> 15]).toEqual([0, 1]);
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
    const p = new EditorPreview(), group = new Group(), camera = new PerspectiveCamera(), probes = new LightingProbes(), on = () => probes.uniforms.fgProbeEye.value.w;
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
    probes.here = false; render(1); expect([on(), probes.asked, probes.uniforms.fgProbes.value, workers[0]!.terminate.mock.calls.length]).toEqual([0, false, null, 1]);
    probes.here = true; render(); expect(workers.length).toBe(2);
  } finally { now.mockRestore(); vi.unstubAllGlobals(); }
});

it("tries again after its worker failed", () => {
  let time = 1;
  const now = vi.spyOn(performance, "now").mockImplementation(() => time), made: { onerror?: () => void }[] = [];
  vi.stubGlobal("Worker", class { constructor() { made.push(this); } onerror?: () => void; postMessage() {} terminate() {} }); vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  try {
    const probes = new LightingProbes(), b = { state: {}, terrainRevision: 1, coatings: { shade: { contacts: { sources: [] } } }, soil: () => 0 }, group = new Group(), camera = new PerspectiveCamera(), p = new EditorPreview();
    const render = () => { for (let i = 0; i < 20; i++) probes.render(p, b as unknown as Blockout, group, camera, true, false); };
    render(); expect(made.length).toBe(1); made[0]!.onerror!(); render(); expect(made.length).toBe(1);
    time += 5000; render(); expect(made.length).toBe(2);
  } finally { now.mockRestore(); vi.unstubAllGlobals(); }
});
