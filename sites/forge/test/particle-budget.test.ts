import { setSoftParticles } from "../src/particle-contacts.js";
import * as T from "three";
import { it, expect } from "vitest";
import { capacity, Particles, birthFraction, particleFade, particleScale } from "../src/particles.js";
import { bursts, maxRate, preset, readEffects, site, sites } from "../src/fx-data.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { FireSurfaces } from "../src/fire-surfaces.js";
import { styleOf } from "../src/effect-style.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import { layout, studio } from "../src/voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";

function eye(x: number) {
  const c = new T.PerspectiveCamera(60, 1, 0.05, 100);
  c.position.x = x;
  c.updateMatrixWorld();
  return c;
}

it("culls against both eyes and restores live sprites on a turn, including tilted tables", () => {
  const batch = new Particles();
  const left = eye(-10), right = eye(10);
  const table = new T.Group();
  table.rotation.y = Math.PI / 2;
  table.scale.setScalar(0.5);
  table.add(batch.mesh);
  batch.configureView(new T.ArrayCamera([left, right]));
  for (const z of [-20, 0, 20]) batch.emit({}, "Sparks", new T.Vector3(8, 0, z), undefined, 128);
  batch.tick(.001, 0, 0);
  expect(batch.count).toBe(256);
  expect(batch.live).toBe(384);
  batch.configureView(eye(0));
  batch.tick(0, 0, 0);
  expect(batch.count).toBe(128);
  batch.reset();
  expect(batch.live).toBe(0);
});

it("fills a shared pool and thins a close plume without erasing it or its simulation", () => {
  const batch = new Particles();
  for (let i=0; i<6; i++) batch.emit({}, "Fire", new T.Vector3(0,0,-1), undefined, maxRate, i);
  const c = eye(0);
  batch.configureView(c);
  batch.tick(.001, 0, 0);
  expect(batch.live).toBe(3072);
  expect(batch.count).toBeGreaterThan(0);
  expect(batch.count).toBeLessThan(256);
  c.position.z = 24;
  c.updateMatrixWorld();
  batch.configureView(c);
  batch.tick(0, 0, 0);
  expect(batch.count).toBe(capacity);
  expect(batch.mesh.geometry.getAttribute("centerFX").updateRanges[0].count).toBe(capacity*3);
});

it("retains high kit emission rates, large-world placement limits and all 24 fire slots", () => {
  const Fire = { ...preset("Fire"), rate: 576 };
  expect(readEffects({recipes:{Fire}}).recipes!.Fire!.rate).toBe(576);
  expect(() => readEffects({recipes:{Fire:{...Fire, rate:577}}})).toThrow();
  const paint = { ...site("Paint"), x: 159000, z: -159000, path: [[-190000,0,201000]] };
  expect(sites(Array(24).fill(paint))![23].path).toEqual(paint.path);
  expect(() => sites([paint], 32000)).toThrow();
  expect(() => sites([{...paint, x:160001}])).toThrow();
  expect(() => sites([{...paint, x:320000}],320000)).not.toThrow();
  expect(() => sites([{...paint, x:320001}],320000)).toThrow();
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial());
  b.halfExtent = 160000;
  b.soil = () => 4000;
  const surfaces = new FireSurfaces(b);
  expect(surfaces.project(new T.Vector3(159,4,-159))).toBe(true);
  expect(surfaces.project(new T.Vector3(-161,4,0))).toBe(false);
});

it("draws dense new fires in one batch and reduces births at distance", () => {
  const group = new T.Group(), b = new Blockout(new T.Scene(), group, groundMaterial());
  const fx = new Workshop(group, b, new Stickers(group), {
    context: { state: "suspended" }
  } as unknown as WorldKit["audio"]);
  b.apply(layout({...studio(), effects: Array.from({length:8}, (_,i) => ({
    ...site("Emitter"), x: (i - 4) * 500, z:-5000,
  }))}));
  fx.apply(true);
  const run = (z:number) => {
    fx.restart();
    const camera = eye(0);
    camera.position.z = z;
    camera.updateMatrixWorld();
    for(let i=0; i<72; i++) fx.tick(1/72,null,camera.position,false,false,()=>false,undefined,camera);
    return fx.batch.count;
  };
  const near = run(0), far = run(24);
  expect(near).toBeGreaterThan(600);
  expect(far).toBeLessThan(near/3);
  expect(far).toBeGreaterThan(0);
  expect(run(50)).toBe(0);
});

it("compensates thinning without inflating local flames or stepping at the old cut-off", () => {
  expect(birthFraction(64,192)).toBe(1);
  expect(birthFraction(900,2)).toBe(1);
  let previous = 1;
  for (let d=0; d<=48; d+=.25) {
    const fraction=birthFraction(d*d,192);
    expect(fraction).toBeLessThanOrEqual(previous);
    expect(previous-fraction).toBeLessThan(.024);
    previous=fraction;
    const coverage = fraction*particleScale(fraction)**2;
    expect(coverage).toBeLessThanOrEqual(1.001);
    expect(coverage).toBeGreaterThan(.85);
  }
  expect(particleFade(30**2)).toBe(1);
  expect(particleFade(40**2)).toBeGreaterThan(0);
  expect(particleFade(48**2)).toBe(0);
  const batch = new Particles();
  batch.emit({},"Fire",new T.Vector3(0,0,-10),undefined,1,1);
  batch.emit({},"Fire",new T.Vector3(0,0,-40),undefined,1,1,undefined,2,.5);
  batch.tick(0,0,0);
  const size = batch.mesh.geometry.getAttribute("diameter");
  const rgba = batch.mesh.geometry.getAttribute("pigment");
  expect(size.getX(1)).toBeCloseTo(2*size.getX(0));
  expect(rgba.getW(1)).toBeCloseTo(.5*rgba.getW(0));
});

it("reserves sparse sprites and restores a pressured plume without changing its simulation", () => {
  const batch = new Particles();
  batch.configureView(eye(0));
  const emit = (count:number) => batch.emit({},"Fire",new T.Vector3(0,0,-7),undefined,count);
  batch.pressure=1;
  emit(64);
  batch.tick(0,0,0);
  expect(batch.count).toBe(64);
  emit(540);
  batch.tick(0,0,0);
  const count=batch.count;
  expect(count).toBeGreaterThan(360);
  expect(count).toBeLessThan(528);
  const positions=batch.mesh.geometry.getAttribute("centerFX");
  const selected=positions.array.slice(0,count*3);
  batch.pressure=0;
  batch.tick(0,0,0);
  expect(batch.live).toBe(604);
  expect(batch.count).toBe(604);
  batch.pressure=1;
  batch.tick(0,0,0);
  expect(batch.count).toBe(count);
  expect(positions.array.slice(0,count*3)).toEqual(selected);
});

it("draws what the engine always had with the small shader, and takes the big one only for a look that needs it", () => {
  const batch = new Particles(), small = batch.mesh.material as T.ShaderMaterial, at = new T.Vector3();
  for (const burst of bursts) for (const layer of styleOf({}, burst).layers) batch.add(layer, at);
  batch.tick(.001, 0, 0);
  const feathered = batch.mesh.material as T.ShaderMaterial;
  expect(feathered.defines?.EVERY_LOOK).toBeUndefined();
  expect(feathered.uniforms.styles).toBeUndefined();
  expect(feathered.uniforms.fgDepth).toBeDefined();
  setSoftParticles(false);
  try { batch.tick(0,0,0); } finally { setSoftParticles(true); }
  expect(batch.mesh.material).toBe(small);
  expect(small.defines?.EVERY_LOOK).toBeUndefined();
  const fire = styleOf({}, "Fire").layers[0];
  for (const change of [{ look: "Star" }, { wide: 160 }, { ragged: 40 }, { spin: 90 }, { heartTint: 0x2040ff }] as const) {
    batch.reset();
    expect(batch.mesh.material).toBe(small);
    batch.add({ ...fire, ...change }, at);
    expect((batch.mesh.material as T.ShaderMaterial).defines).toEqual({ EVERY_LOOK: "" });
  }
  // A new color, speed or lifetime is no new look.
  batch.reset();
  batch.add({ ...fire, from: 0x2040ff, speed: 3000, life: 2000 }, at);
  expect(batch.mesh.material).toBe(small);
  batch.dispose();
});
