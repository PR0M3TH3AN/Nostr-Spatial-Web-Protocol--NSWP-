import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Beam, BeamLight, DUST, LIGHT_LAYER, type BeamShape } from "../src/beam.js";
import { boxTriangles, LightPool, lit } from "../src/light-pool.js";
import { masks, maskTexture, maskValue } from "../src/light-masks.js";
import { AtmosphereStop, countS, effectTurns, settleS, turnLines } from "../src/room-atmosphere-stop.js";
import { evening, type RoomAtmosphere } from "../src/room-atmosphere.js";

afterEach(() => vi.unstubAllGlobals());
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z), room = new T.Box3(v(-2, 0, -2), v(2, 3, 2));
const look = { color: 0xffffff, air: 1, dust: 1, soft: .5, mask: "none" } as const;
const cone: BeamShape = { kind: "cone", from: v(0, 3, 0), along: v(0, -1, 0), lens: .1, angle: Math.PI / 6, length: 3 };
const tube: BeamShape = { kind: "tube", from: v(0, 3, 0), along: v(0, -1, 0), half: v(0, 0, .6), thick: .05, angle: Math.PI / 4, ends: .1, length: 3 };
const shaft: BeamShape = { kind: "shaft", from: v(0, 2, 2), along: v(0, -1, -1), across: v(.5, 0, 0), up: v(0, .25, 0), length: 3 };

it("chooses a constant beam shape outside the seven masked samples in a single air program", () => {
  const beams = [cone, tube, shaft].map(shape => new Beam(new BeamLight(shape, look, room)));
  try {
    const programs = beams.map(b => b.air.material);
    expect(new Set(programs.map(m => m.fragmentShader)).size).toBe(1);
    expect(new Set(programs.map(m => JSON.stringify(m.defines)))).toEqual(new Set([JSON.stringify({ STEPS: 7 })]));
    const source = programs[0]!.fragmentShader;
    const march = source.split("float beamSum(")[1]?.split("void main()")[0];
    expect(march).toContain("i<STEPS");
    expect(march).toContain("beamMasked(q,2.2)");
    expect(march).not.toMatch(/beamSpan\.z>|beamThin>/);
    for (const kind of ["CONE", "TUBE", "SHAFT"]) expect(source).toContain("beamSum(o,d,t0,part," + kind + ")");
  } finally { for (const beam of beams) beam.dispose(); }
});

it("knows where a place is in a spotlight's cone, and in light through a window", () => {
  const spot = new BeamLight(cone, look, room);
  // At the lens its edge is a decimetre out, and three metres on it has opened by thirty degrees.
  expect(spot.at(v(.1, 3, 0)).setZ(0).length()).toBeCloseTo(1);
  expect(spot.at(v(0, 0, .1 + 3 * Math.tan(Math.PI / 6))).setZ(0).length()).toBeCloseTo(1);
  expect(spot.near(v(0, 1.5, 0), 0)).toBe(true);
  expect(spot.near(v(1.5, 1.5, 0), .1)).toBe(false);
  const window = new BeamLight(shaft, look, room), at = window.at(v(.5, 2.25, 2));
  expect(at.toArray().map((n) => +n.toFixed(5) + 0)).toEqual([1, 1, 0]);
  expect(window.at(v(0, 1, 1)).z).toBeCloseTo(Math.SQRT2);
  expect(window.near(v(0, 1, 1), 0)).toBe(true);
  expect(window.near(v(0, 2.8, 1), .1)).toBe(false);
});
it("lets a tube light shine from its whole length, and open to its sides", () => {
  const light = new BeamLight(tube, look, room);
  // Its end is its edge at the tube, and a little past it on the floor. To the sides it opens by a metre with every metre.
  expect(Math.abs(light.at(v(0, 3, .6)).x)).toBeCloseTo(1);
  expect(Math.abs(light.at(v(0, 0, .6)).x)).toBeLessThan(.7);
  expect(Math.abs(light.at(v(2.05, 1, 0)).y)).toBeCloseTo(1);
  expect(light.near(v(0, 2.9, .55), 0)).toBe(true);
  expect(light.near(v(0, 2.9, .9), .1)).toBe(false);
});
it("shows its shafts as thick as the air is asked to be, and none without", () => {
  const beam = new Beam(new BeamLight(tube, { ...look, air: 4 }, room));
  beam.set("full"); beam.frame(v(1.9, 1.6, 1.9), 1, 0, .25);
  expect(beam.air.material.uniforms.airGain!.value).toBe(1);
  beam.frame(v(1.9, 1.6, 1.9), 1, 0, 0);
  expect([beam.air.visible, beam.dust.visible]).toEqual([false, true]);
});
it("shows its far side to somebody inside it, and never to a shadow map", () => {
  const beam = new Beam(new BeamLight(cone, look, room));
  beam.frame(v(1.8, 1.6, 0), 1, 5);
  expect([beam.air.material.side, beam.air.material.depthTest]).toEqual([T.FrontSide, true]);
  beam.frame(v(.2, 1.6, 0), 1, 5);
  expect([beam.air.material.side, beam.air.material.depthTest]).toEqual([T.BackSide, false]);
  const shadow = new T.PerspectiveCamera();
  for (const m of [beam.air, beam.dust]) expect(m.layers.test(shadow.layers)).toBe(false);
  shadow.layers.enable(LIGHT_LAYER);
  expect(beam.air.layers.test(shadow.layers)).toBe(true);
  // Its outside faces outwards, or nothing of it would be drawn from there.
  for (const shape of [cone, tube, shaft]) {
    const light = new BeamLight(shape, look, room), g = new Beam(light).air.geometry, p = g.getAttribute("position") as T.BufferAttribute, i = g.index!.array, middle = g.boundingSphere!.center;
    for (let k = 0; k < i.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => new T.Vector3().fromBufferAttribute(p, i[k + n]!)) as [T.Vector3, T.Vector3, T.Vector3];
      expect(b.clone().sub(a).cross(c.sub(a)).dot(a.clone().sub(middle)), shape.kind).toBeGreaterThan(0);
    }
  }
});
it("has a cheaper version and an off", () => {
  const beam = new Beam(new BeamLight(shaft, look, room));
  beam.set("light");
  expect(beam.air.material.defines.STEPS).toBe(1);
  expect(beam.dust.geometry.instanceCount).toBe(DUST.light);
  beam.set("full", "off");
  expect([beam.air.visible, beam.dust.visible]).toEqual([true, false]);
  beam.set("off");
  expect([beam.air.visible, beam.dust.visible]).toEqual([false, false]);
});
it("lands on what faces it in its reach, and on nothing else", () => {
  const spot = new BeamLight(cone, look, room), place = new T.Matrix4(), box = (min: T.Vector3, max: T.Vector3) => (add: Parameters<typeof boxTriangles>[0]) => boxTriangles(add, new T.Box3(min, max), place);
  // A floor: its top alone, two triangles. A table far off to one side: none.
  expect(lit(spot, box(v(-2, -.1, -2), v(2, 0, 2))).positions).toHaveLength(18);
  expect(lit(spot, box(v(-2, -.1, -2), v(2, 0, 2))).normals.slice(0, 3)).toEqual([0, 1, 0]);
  expect(lit(spot, box(v(1.8, 2, 1.8), v(2, 2.2, 2))).positions).toHaveLength(0);
  const pool = new LightPool(spot, "brighten", 1, box(v(-2, -.1, -2), v(2, 0, 2)));
  expect(pool.triangles).toBe(2);
  expect(pool.mesh.visible).toBe(true);
  expect(new LightPool(spot, "mask", 1, () => {}).mesh.visible).toBe(false);
});
it("makes its masks here, always the same", () => {
  for (const kind of masks) {
    const { data } = maskTexture(kind).image as { data: Uint8Array };
    expect(maskTexture(kind)).toBe(maskTexture(kind));
    const mean = data.reduce((a, b) => a + b, 0) / data.length / 255;
    expect(mean, kind).toBeGreaterThan(.3);
    if (kind !== "none") expect(mean, kind).toBeLessThan(.95);
  }
  expect(maskValue("bars", .36, .5)).toBe(0);
  expect(maskValue("bars", 0, .5)).toBe(1);
});
it("times each effect there and back, and puts the switches back", async () => {
  let now = 0;
  vi.stubGlobal("performance", { now: () => now });
  const drawn: string[] = [], effects = { settled: false, setup: { ...evening }, frame() { drawn.push(JSON.stringify(this.setup)); } };
  const budget = { held: 0, hold() { this.held++; return 0; }, release() { this.held--; } };
  const said: string[] = [], stop = new AtmosphereStop(() => effects as unknown as RoomAtmosphere, (t) => said.push(t), () => v(0, 0, 0), () => false, budget);
  stop.frame();
  // Nothing is built, and nothing drawn, until somebody asks.
  expect(drawn).toHaveLength(0);
  stop.on = true; stop.setup.mask = "bars";
  stop.time();
  const names = Object.keys(effectTurns);
  // Nothing is counted while a lamp's light on the walls is being put together again.
  for (let i = 0; i < 500; i++) stop.frame(now += 20);
  expect(new Set(drawn).size).toBe(1);
  // A headset under strain gives nothing up while the parts are timed, and may again afterwards.
  expect(budget.held).toBe(1);
  effects.settled = true;
  for (let i = 0; i < 50 * 2 * names.length * (settleS + countS + 1) && stop.timing; i++) { stop.frame(now += 20); await Promise.resolve(); await Promise.resolve(); }
  expect(stop.timing).toBe(false);
  expect(budget.held).toBe(0);
  expect(stop.lines).toHaveLength(names.length);
  expect(stop.lines[0]).toContain("50.0 frames a second");
  expect(new Set(drawn).size).toBe(names.length);
  stop.frame(now += 20);
  expect(effects.setup.mask).toBe("bars");
  expect(turnLines([])[0]).toContain("not timed");
});
it("waits with the first effect until the close-up walls beside it are all there", () => {
  let there = false;
  const effects = { settled: true, setup: { ...evening }, frame() {} };
  const stop = new AtmosphereStop(() => effects as unknown as RoomAtmosphere, () => {}, () => v(0, 0, 0), () => false, undefined, undefined, () => there);
  const counting = () => !!(stop as unknown as { now?: object }).now;
  let now = performance.now();
  stop.time();
  for (let i = 0; i < 100; i++) stop.frame(now += 50);
  expect(counting()).toBe(false);
  there = true;
  for (let i = 0; i < 40; i++) stop.frame(now += 50);
  expect(counting()).toBe(true);
});
it("says when the light that its switch asks for is on the walls, also once it is off again", () => {
  const effects = { settled: false, setup: { ...evening }, frame() {} }, stop = new AtmosphereStop(() => effects as unknown as RoomAtmosphere, () => {}, () => v(0, 0, 0), () => false);
  expect(stop.inPlace).toBe(true);
  stop.on = true;
  expect(stop.inPlace).toBe(false);
  effects.settled = true; stop.frame();
  expect(stop.inPlace).toBe(true);
  stop.on = false; effects.settled = false; stop.frame();
  expect([effects.setup.lamps, stop.inPlace]).toEqual(["built", false]);
});
