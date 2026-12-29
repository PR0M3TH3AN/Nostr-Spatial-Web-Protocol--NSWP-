import * as T from "three";
import { expect, it } from "vitest";
import { Atmosphere } from "../src/atmosphere.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Forge } from "../src/forge.js";
import { cloudHeight } from "../src/sky-shadows.js";
import { cloudShadowControl } from "../src/sky-controls.js";
import { Wrist } from "../src/wrist.js";
import { noon } from "../src/environment.js";
import { leafThrough } from "../src/leaf-light.js";
import { LocalReflection } from "../src/local-reflection.js";
import { resolveSky } from "../src/solar.js";
import { studio, type Studio } from "../src/voxel/studio.js";

const day = (): Studio => ({ ...studio(), azimuth: 32, sun: 252, fill: 104,
  atmosphere: { ...noon, minutes: 880, scale: 50, stretch: 30, pattern: 80, clouds: 52 } });
const renderer = (xr = false) => ({ shadowMap: { enabled: false }, xr: { isPresenting: xr } }) as T.WebGLRenderer;

function world() {
  const scene = new T.Scene(), model = new T.Group(), sun = new T.DirectionalLight(), fill = new T.HemisphereLight();
  const air = new Atmosphere(scene, model, sun, fill), water = new T.Vector4();
  air.computer = true;
  const dome = (scene.getObjectByName("forge-daylight") as T.Mesh<T.BufferGeometry, T.ShaderMaterial>).material;
  const apply = (s: Studio) => air.apply(s, new T.Color(), water);
  apply(day());
  return { model, air, sun, fill, water, dome, apply };
}

it("leaves a cold start untouched even if the first press is undone during loading", async () => {
  const { air, model, dome, sun, water } = world();
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshLambertMaterial());
  mesh.receiveShadow = true;
  model.add(mesh);
  const before = [dome.fragmentShader, mesh.material.version, sun.intensity, water.w];
  const loading = air.setCloudShadows(true);
  await air.setCloudShadows(false);
  await loading;
  air.update(1, true, false, false);
  expect(air.cloudShadows).toBe(false);
  expect(dome.uniforms.cloudMask).toBeUndefined();
  expect([dome.fragmentShader, mesh.material.version, sun.intensity, water.w]).toEqual(before);
  await air.setCloudShadows(true);
  const version = mesh.material.version;
  expect(version).toBeGreaterThan(0);
  await air.setCloudShadows(false);
  await air.setCloudShadows(true);
  expect(mesh.material.version).toEqual(version);
});

it("takes the same share of sunlight and glints, without changing the recipe, fill or cached shadows", async () => {
  const { sun, air, fill, water, apply } = world(), s = day(), copy = structuredClone(s);
  apply(s);
  const power = sun.intensity, glint = water.w, sky = fill.intensity;
  expect(air.cloudShadows).toBe(false);
  air.follow(new T.Vector3(0, 5.6, 9), 32);
  sun.shadow.needsUpdate = false;
  await air.setCloudShadows(true);
  const dark = sun.intensity;
  // A small opening in a broad bank at this bearing.
  expect(dark / power).toBeGreaterThan(.8);
  expect(dark / power).toBeLessThan(.9);
  expect(water.w / glint).toBeCloseTo(dark / power, 12);
  expect(air.sunBeforeClouds).toBe(power);
  expect(air.sunPowerAt(new T.Vector3(0, 5.6, 9))).toBe(dark);
  expect(air.sunPowerAt(new T.Vector3(-9, 4, -6))).toBeGreaterThan(air.sunPowerAt(new T.Vector3(9, 4, -6)));
  const wind = new T.Vector4(1, 0, 1, 0);
  air.update(12, false, false, false, 0, 0, false, wind);
  expect(sun.intensity).toBe(dark);
  air.update(12, true, false, false, 0, 0, false, wind);
  expect(sun.intensity).not.toBeCloseTo(dark, 2);
  expect(water.w / glint).toBeCloseTo(sun.intensity / power, 12);
  expect(fill.intensity).toBe(sky);
  expect(sun.shadow.needsUpdate).toBe(false);
  await air.setCloudShadows(false);
  expect([sun.intensity, water.w]).toEqual([power, glint]);
  expect(s).toEqual(copy);
});

it("holds the preview off for the standard speed test and respects a press during it", async () => {
  const { air, sun } = world();
  air.shadowsHere = true;
  air.follow(new T.Vector3(0, 5.6, 9), 32);
  await air.setCloudShadows(true);
  const power = sun.intensity, first = air.holdStart();
  expect(sun.intensity).toBeGreaterThan(power);
  first.show(false);
  expect(first.same()).toBe(true);
  first.release();
  expect(sun.intensity).toBe(power);
  const second = air.holdStart();
  await air.setCloudShadows(false);
  expect(second.same()).toBe(false);
  second.release();
  expect(air.shadowsHere).toBe(true);
  expect(air.cloudShadows).toBe(false);
  expect(sun.intensity).toBe(air.sunBeforeClouds);
});

it("leaves space, a flat sky, night and clear air alone, and uses the active weather channel", async () => {
  const { air, sun, water, apply, dome } = world();
  await air.setCloudShadows(true);
  for (const atmosphere of [undefined, { ...noon, space: true }, { ...noon, minutes: 0 }, { ...noon, clouds: 0 }]) {
    const s = day();
    if (atmosphere) s.atmosphere = atmosphere; else delete s.atmosphere;
    apply(s);
    const power = atmosphere ? resolveSky(s).sunPower : s.sun / 100;
    expect([sun.intensity, water.w]).toEqual([power, atmosphere ? Math.min(1, power * .65) : -1]);
    expect(dome.uniforms.cloudMask.value.y).toBe(0);
  }
  const s = day();
  s.atmosphere!.clouds = 0;
  s.climate = { kind: "Rain", amount: 70, channel: 1, sound: 0 };
  apply(s);
  const clear = sun.intensity;
  air.update(0, true, false, false, 0, 0, true);
  expect(dome.uniforms.cloudMask.value.x).toBeCloseTo(.79 - .6 * resolveSky(s, s.climate).coverage);
  expect(sun.intensity).toBeLessThan(clear);
  air.update(0, true, false, false, 0, 0, false);
  expect(sun.intensity).toBe(clear);
});

// Evaluate the shader's vector weights independently of the CPU's four adjacent knots.
function rendered(dome: T.ShaderMaterial, x: number, z: number) {
  const u = dome.uniforms, mask = u.cloudMask.value, drift = u.cloudWind.value;
  const weights = (p: number) => new T.Vector4().fromArray([.5, .25, 0, -.25].map(d =>
    T.MathUtils.smoothstep(1 - 4 * Math.abs(p + d - Math.floor(p + d) - .5), 0, 1)));
  const patch = (a: number, b: number) => weights(b).dot(weights(a).applyMatrix4(u.cloudKnots.value));
  return 1 - mask.y * patch(x - drift.x, z - drift.y);
}

it("aligns the sun on the dome, the eye and each receiver across negative coordinates, wind, heights, table turns and stereo", async () => {
  const { air, dome, model, sun } = world(), u = dome.uniforms, power = sun.intensity;
  model.position.set(-8, .44, 6);
  model.rotation.set(.8, -.9, .12);
  model.scale.setScalar(.012);
  model.updateMatrixWorld();
  await air.setCloudShadows(true);
  air.shadowsHere = false;
  for (const xr of [false, true]) {
    const draws: number[] = [];
    const at = (p: T.Vector3) => {
      const w = new T.Vector4(p.x, p.y, p.z, 1).applyMatrix4(model.matrixWorld);
      return rendered(dome, w.dot(u.cloudX.value), w.dot(u.cloudZ.value));
    };
    for (let i = 0; i < 32; i++) {
      const eye = new T.Vector3(i*19-304, i-4, 60-i*7);
      air.follow(eye, 320);
      air.update(i === 0 ? 13 : 0, true, false, false, 0, 0, false, new T.Vector4(-.6,.8,.7,0));
      air.before(renderer(xr), false);
      const d = u.sunDir.value, k = u.skyLight.value.z / (d.y+.12), f = u.formation.value, shift = u.cloudEye.value;
      const visible = rendered(dome, d.x*k*f.y+f.x+shift.x, d.z*k+shift.y);
      expect(1 / u.cloudMask.value.z).toBeCloseTo(visible, 10);
      expect(sun.intensity / power).toBeCloseTo(visible, 10);
      expect(at(eye)).toBeCloseTo(visible, 10);
      expect(at(eye.clone().addScaledVector(d, 12))).toBeCloseTo(visible, 10);
      expect(sun.castShadow).toBe(false);
      draws.push(sun.intensity * u.cloudMask.value.z * at(new T.Vector3(3, 5, -2)));
    }
    expect(Math.max(...draws)-Math.min(...draws)).toBeLessThan(1e-10);
  }
});

function compile(material: T.Material) {
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { vertexShader, fragmentShader, uniforms: {}, defines: material.defines } as T.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, renderer());
  return shader;
}
const slots = (source: string) => [...source.matchAll(/uniform\s+(?:highp )?sampler\w+\s+([^;]+);/g)]
  .flatMap(m => m[1]!.split(",")).sort();

it("adds no sampler to the real ground, walls, roofs or later trees and dims sun before leaf light alone", async () => {
  const model = new T.Group(), ground = groundMaterial(), b = new Blockout(new T.Scene(), model, ground);
  b.coatings.reflection = new LocalReflection();
  b.apply({ ...day(), surface: "natural" });
  const land = new T.Mesh(new T.BufferGeometry(), ground);
  land.receiveShadow = true;
  model.add(land);
  const wall = model.children.find(o => o instanceof T.InstancedMesh && o.receiveShadow && o.geometry.hasAttribute("planCenter")) as T.InstancedMesh;
  const materials = [ground, wall.material as T.Material, b.roofs.cap.material, b.sketches.mesh.material as T.Material];
  const { shade } = b.coatings;
  shade.rooms.enabled = shade.probes.asked = true;
  shade.programs.touch();
  const before = materials.map(compile);
  expect(before.map(s => slots(s.fragmentShader).length)).toEqual([13,12,2,12]);
  await b.atmosphere.setCloudShadows(true);
  for (const [i, material] of materials.entries()) {
    const after = compile(material);
    expect(after.fragmentShader).toContain("cloudBody(vCloud)");
    expect(after.vertexShader).toContain("mvPosition.xyz");
    for (const part of ["vertexShader", "fragmentShader"] as const)
      expect(slots(after[part])).toEqual(slots(before[i]![part]));
  }
  b.apply({ ...day(), surface: "gray" });
  for (const worn of [false, true]) {
    const material = b.terrainMaterial(worn);
    b.atmosphere.cloudGround(material);
    const fragment = compile(material).fragmentShader;
    expect(slots(fragment)).toHaveLength(worn ? 14 : 1);
    expect(fragment.includes("cloudBody(vCloud)")).toBe(!worn);
  }
  b.terrain = () => 0;
  b.apply({ ...day(), plants: [{ kind: "oak", x: 2000, z: -2000 }] });
  b.refreshPlants(true);
  const tree = [...b.planting.batches.values()].find(mesh => mesh.count)!;
  const leaf = compile(tree.material as T.Material).fragmentShader;
  const shadow = leaf.indexOf("cloudBody(vCloud)");
  expect(leaf.indexOf("getDirectionalLightInfo(")).toBeGreaterThan(leaf.indexOf("getPointLightInfo("));
  expect(shadow).toBeGreaterThan(leaf.indexOf("getDirectionalLightInfo("));
  expect(leaf.indexOf(leafThrough)).toBeGreaterThan(shadow);
  expect(leaf.split("cloudBody(vCloud)")).toHaveLength(2);
});

it("keeps the wrist on Sky for one-press undo and shares the explicit on/off action with a builder", async () => {
  const { air } = world();
  const state = day(), before = structuredClone(state);
  let refreshes = 0;
  const f = { panel: "lighting", inXR: true, blockout: { state, atmosphere: air }, pen: { enabled: false },
    refreshActions() { refreshes++; } } as unknown as Forge;
  const desk = cloudShadowControl(f), wrist = new Wrist(f), page = Forge.prototype.workshopPage.call(f);
  wrist.open("sky");
  expect(desk.label).toBe("Cloud shadows");
  const [row] = wrist.rows(desk);
  expect(row!.hidden!()).toBe(false);
  await row!.act();
  expect(row!.on!()).toBe(true);
  expect(row!.hidden!()).toBe(false);
  await row!.act();
  expect(desk.on!()).toBe(false);
  for (let i = 0; i < 2; i++) expect(await page.cloudShadows(true)).toEqual({ ok: true, on: true });
  expect(refreshes).toBe(2);
  expect(desk.on!()).toBe(true);
  await desk.act();
  expect(row!.on!()).toBe(false);
  expect(state).toEqual(before);
  state.atmosphere!.space = true;
  expect(row!.hidden!()).toBe(true);
  expect((await page.cloudShadows(true)).ok).toBe(false);
  delete state.atmosphere;
  expect(desk.hidden!()).toBe(true);
});


it("keeps the torn outline and spreads shade across tens of metres even with small stretched clouds", async () => {
  const { air, dome, apply } = world();
  await air.setCloudShadows(true);
  expect(dome.fragmentShader).toContain(".65*m.r+.26*n.r+.09*n.g");
  expect(dome.fragmentShader).not.toContain("alpha=cloudBody");
  expect(dome.fragmentShader).toContain("1.-1./cloudMask.z");
  const s = day();
  const at = (x:number) => air.sunPowerAt(new T.Vector3(x,6,-3))/air.sunBeforeClouds;
  expect(Math.abs(at(-4)-at(4))).toBeLessThan(.03);
  s.atmosphere!.scale = 1;
  s.atmosphere!.stretch = 100;
  apply(s);
  const step = cloudHeight(1,5) / (4*5);
  // At 25 m each side of the midpoint we must still be inside 10–90%.
  expect(step).toBe(83);
  expect(T.MathUtils.smoothstep(.5-25/step,0,1)).toBeGreaterThan(.1);
  expect(T.MathUtils.smoothstep(.5+25/step,0,1)).toBeLessThan(.9);
  // A cubic transition between arbitrary knots has slope <= 1.5 per cell.
  let largest = 0;
  for (let x=-256; x<256; x++) largest=Math.max(largest, Math.abs(at(x+1)-at(x)));
  expect(largest).toBeGreaterThan(.002);
  expect(largest).toBeLessThanOrEqual(.72*1.5/step);
});

it("dims the yard under a visible cloud, then clears as the same patch uncovers the sun", async () => {
  const { air, dome, sun, water, apply } = world(), s=day();
  s.azimuth=337;
  s.atmosphere!.speed=20;
  s.atmosphere!.pattern=10;
  apply(s);
  const power=sun.intensity, glint=water.w;
  air.follow(new T.Vector3(0,5.6,9),32);
  await air.setCloudShadows(true);
  // Independent bilinear samples of the real tile along the solar ray.
  const u=dome.uniforms, {data,width}=u.skyNoise.value.image;
  const sample=(x:number,y:number,channel=0)=>{
    const a=x*width-.5,b=y*width-.5,i=Math.floor(a),j=Math.floor(b);
    const at=(x:number,y:number)=>data[4*((x&(width-1))+width*(y&(width-1)))+channel]/255;
    const mix=T.MathUtils.lerp;
    return mix(mix(at(i,j),at(i+1,j),a-i),mix(at(i,j+1),at(i+1,j+1),a-i),b-j);
  };
  const alpha=()=>{
    const d=u.sunDir.value, f=u.formation.value, w=u.drift.value;
    const k=u.skyLight.value.z/(d.y+.12), p=u.cloudEye.value;
    const x=d.x*k*f.y+f.x+p.x, y=d.z*k+p.y, m=sample(x-w.x,y-w.y);
    const a=x*2.52-w.x*1.43+.16*m, b=y*2.52-w.y*1.43+.16*m;
    const edge=.79-.6*u.coverage.value;
    return T.MathUtils.smoothstep(.65*m+.26*sample(a,b)+.09*sample(a,b,1),edge-.06,edge+.105);
  };
  expect(alpha()).toBeGreaterThan(.95);
  expect(sun.intensity/power).toBeLessThan(.4);
  expect(water.w/glint).toBeCloseTo(sun.intensity/power,10);
  const a=75*Math.PI/180;
  air.update(240,true,false,false,0,0,false,new T.Vector4(Math.sin(a),-Math.cos(a),.12,0));
  expect(alpha()).toBeLessThan(.05);
  expect(sun.intensity/power).toBeGreaterThan(.9);
  expect(water.w/glint).toBeCloseTo(sun.intensity/power,10);
});

it("keeps the low-sun field smooth across the moor even without a caster shadow", async () => {
  const { air, apply } = world(), s = day(), p = new T.Vector3();
  s.atmosphere!.speed = 20;
  apply(s);
  air.shadowsHere = false;
  await air.setCloudShadows(true);
  const a = 75 * Math.PI / 180;
  air.update(240, true, false, false, 0, 0, false, new T.Vector4(Math.sin(a), -Math.cos(a), .12, 0));
  s.azimuth = 90;
  Object.assign(s.atmosphere!, { minutes: 423, clouds: 48, pattern: 48, stretch: 8, speed: 0 });
  apply(s);
  const gain = (x: number, z: number) => air.sunPowerAt(p.set(x, 4, z)) / air.sunBeforeClouds;
  let max = 0;
  for (let x = 4; x < 24; x += .25) for (let z = 6; z < 22; z += .25) {
    const g = gain(x, z);
    max = Math.max(max, Math.hypot(gain(x + .25, z) - g, gain(x, z + .25) - g));
  }
  expect(max).toBeGreaterThan(.0001);
  expect(max).toBeLessThan(.001);
});

it("drops a pending cloud switch on load and starts the next world with the original daylight", async () => {
  const { air, apply, dome, sun } = world();
  const loading = air.setCloudShadows(true);
  air.resetSkyPreview();
  apply(day());
  await loading;
  expect(dome.uniforms.cloudMask).toBeUndefined();
  expect(air.cloudShadows).toBe(false);
  await air.setCloudShadows(true);
  air.resetSkyPreview();
  expect(air.cloudShadows).toBe(false);
  expect(sun.intensity).toBe(air.sunBeforeClouds);
  expect(dome.uniforms.cloudMask.value.y).toBe(0);
});
