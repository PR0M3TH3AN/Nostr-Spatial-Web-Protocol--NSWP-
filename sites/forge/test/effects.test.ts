import { it, expect } from "vitest";
import * as T from "three";
import { pumpHouse } from "../src/pump.js";
import { pumpCollection, encodeKit, decodeKit } from "../src/catalog.js";
import { channels, site, sites, readEffects, preset, type Pack } from "../src/fx-data.js";
import { capacity, Particles } from "../src/particles.js";
import { encodeMap, PackedMaps, sampleMaps } from "../src/packed-maps.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { spread, maskTest, contains } from "../src/spread.js";
import { Motion, insertKey, track, lift } from "../src/timeline.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { checked } from "../src/library.js";
import { PlacedModels } from "../src/studio-instances.js";
import { lantern } from "../src/studio-model.js";
import { putModel } from "../src/studio-assets.js";
import { LocalReflection } from "../src/local-reflection.js";

it("keeps the pump layout, timeline, controls and kit on reload and co-edit", async () => {
  const a = pumpHouse(),
    s = a.studio!;
  expect(await stateRoot(checked(JSON.parse(JSON.stringify(a))))).toBe(await stateRoot(a));
  const yard = pumpHouse(true);
  expect(await stateRoot(yard)).not.toBe(await stateRoot(a));
  expect(await stateRoot(checked(JSON.parse(JSON.stringify(yard))))).toBe(await stateRoot(yard));
  const line = yard.studio!.effects!.find((s) => s.kind === "Cable" && s.tension)!;
  const deck = yard.studio!.models![0].poses[0];
  expect(line.channel).toBe(deck.channel);
  expect(yard.studio!.effects![line.pinB! - 1].kind).toBe("Crate");
  expect(yard.studio!.signs!.find((s) => s.text === "HOIST")?.channel).toBe(deck.channel);
  const b = structuredClone(s);
  b.effects!.pop();
  expect(applyEdit(a, difference(s, b)).studio).toEqual(b);
  expect(await decodeKit(await encodeKit(pumpCollection))).toEqual(pumpCollection);
  expect(() => sites([site("Probe"), site("Probe")])).toThrow();
  expect(() => sites([{ ...site("Paint"), path: Array(81).fill([0, 0, 0]) }])).toThrow();
  expect(() => sites([{ ...site("Gate"), track: { ...site("Gate").track!, duration: 0 } }])).toThrow();
  expect(() => readEffects({ recipes: { Smoke: { ...preset("Smoke"), rate: 1e9 } } })).toThrow();
});
it("animates one copy, keeping the model hash and static sibling", () => {
  const group = new T.Group(),
    models = new PlacedModels(group),
    lamp = lantern();
  const pose = { x: 0, y: 4000, z: 0, scale: 100, yaw: 0 };
  const assets = putModel(putModel(undefined, lamp, pose), lamp, {
    ...pose,
    x: 1000,
    liftMm: 500,
    track: lift,
    channel: 1,
  });
  const mesh = () => group.children[0] as T.InstancedMesh;
  models.apply(assets, () => 4);
  models.animate(4, true, () => true);
  expect(mesh().instanceMatrix.array[13]).toBe(4);
  expect(mesh().instanceMatrix.array[29]).toBe(7.5);
  models.animate(0, false, () => false);
  expect(mesh().instanceMatrix.array[29]).toBe(4.5);
  models.animate(0, false, () => false, assets[0].poses[1], 50);
  expect(mesh().instanceMatrix.array[29]).toBe(6);
  models.animate(0.01, true, () => false);
  expect(mesh().instanceMatrix.array[29]).toBe(4.5);
  expect(assets[0].poses[1].y).toBe(4000);
});
it("uses all seven embedded texture inputs and rejects corrupt and oversized packs", async () => {
  const p: Pack = { slot: "gray", maps: {}, mix: 100, repeat: 1500 };
  for (const key of channels) p.maps[key] = encodeMap(new Uint8ClampedArray(4096).fill(123), key);
  const copy = structuredClone(pumpCollection);
  copy.paint.effects!.pack = p;
  copy.paint.effects!.marks = { Crack: "Impact" };
  copy.paint.effects!.stamp = sites([{ ...site("Paint"), path: [[10, 0, 400]] }])![0];
  const code = await encodeKit(copy);
  expect(code.length).toBeLessThan(24576);
  expect(await decodeKit(code)).toEqual(copy);
  const maps = new PackedMaps();
  maps.set(p);
  expect(maps.uniforms.fgMaps.value?.image.data?.length).toBe(12288);
  maps.set();
  expect(maps.uniforms.fgMaps.value).toBeNull();
  p.maps.Color = "bad";
  await expect(encodeKit(copy)).rejects.toThrow();
  p.maps.Color = "x".repeat(24576);
  await expect(encodeKit(copy)).rejects.toThrow();
});
it("puts `discard` in blocks and sketches only while the pack has an Opacity picture", () => {
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial());
  const kit = pumpHouse().studio!;
  const maps = Object.fromEntries((["Color", "Opacity"] as const).map(k => [k, encodeMap(new Uint8ClampedArray(4096).fill(200), k)]));
  const paint = (pack?: Pack) => b.apply({ ...kit, paint: { ...pumpCollection.paint, effects: { ...pumpCollection.paint.effects!, pack } } });
  const coated = () => [b.captureObjects()[0] as T.Mesh, b.sketches.mesh].map(o => o.material as T.Material);
  const look = () => coated().map(m => [m.customProgramCacheKey(), m.defines?.FG_OPACITY, m.version]);
  paint({ slot: "gray", mix: 100, repeat: 1500, maps: { Color: maps.Color } });
  const plain = look();
  expect(plain.map(([key, define]) => [key, define])).toEqual([["building-grid", undefined], ["trace-grid", undefined]]);
  const pack: Pack = { slot: "gray", mix: 100, repeat: 1500, maps };
  paint(pack);
  expect(look()).toEqual(plain.map(([key, , version]) => [key, 1, (version as number) + 1]));
  // The same kind of pack again makes no new program.
  paint({ ...pack, mix: 50 });
  expect(look()).toEqual(plain.map(([key, , version]) => [key, 1, (version as number) + 1]));
  // Without any picture the walls' programs drop all of the reading too (light-programs.ts), in the same change. Nothing was drawn yet, so all of
  // this only marks them. What happens to walls that were drawn stands in light-programs.test.ts.
  const reads = () => coated().map(m => m.defines?.FG_NO_MAPS === undefined);
  expect(reads()).toEqual([true, true]);
  paint();
  expect(reads()).toEqual([false, false]);
  expect(look()).toEqual(plain.map(([key, , version]) => [key, undefined, (version as number) + 2]));
  // Every `discard` stands inside the #ifdef, and nothing else does.
  const [, guarded] = sampleMaps.match(/#ifdef FG_OPACITY\n([\s\S]*?)#endif/)!;
  expect(guarded.trim()).toBe("if(mix(1.,c.a,paint)<.5)discard;");
  expect(sampleMaps.replace(guarded, "")).not.toContain("discard");
});
it("spreads around a barrier, stops at a sealed cut and follows active gates", () => {
  const s = { ...site("Paint"), w: 1800, path: [[4000, 0, 0]] };
  const mask = { ...site("Mask"), x: 2000, w: 480, d: 650, channel: 3 };
  const path = spread(
    s,
    maskTest([mask], () => true),
  );
  expect(path.some((p) => p.point.x > 3.8)).toBe(true);
  expect(path.every((p) => !contains(mask, p.point))).toBe(true);
  mask.d = 3000;
  expect(
    spread(
      s,
      maskTest([mask], () => true),
    ).every((p) => p.point.x < 2),
  ).toBe(true);
  expect(
    spread(
      s,
      maskTest([mask], () => false),
    ).some((p) => p.point.x > 3.8),
  ).toBe(true);
  for (const shape of ["Box", "Sphere", "Cylinder"] as const) {
    const keep = { ...mask, shape, inside: true };
    expect(maskTest([keep], () => true)(new T.Vector3(2, 0, 0))).toBe(true);
    expect(maskTest([keep], () => true)(new T.Vector3(0, 0, 0))).toBe(false);
  }
});
it("moves collision, interpolates preview without mutating starting pose and feathers a traveling gust", () => {
  const gate = site("Gate"),
    m = new Motion(gate, new T.Vector3(0, 1.1, 0));
  expect(m.clear(0, 0, 0, 1.6)).toBe(false);
  m.update(0, false, 0.5);
  expect(m.target.y).toBeCloseTo(2.6);
  m.update(3, true);
  expect(m.clear(0, 0, 0, 1.6)).toBe(true);
  m.update(3, false);
  expect(m.target.y).toBeCloseTo(1.1);
  const g = new Motion(site("Gust"), new T.Vector3());
  expect(g.weight(new T.Vector3(1.2, 0, 0))).toBeLessThan(0.4);
  g.update(3, true);
  expect(g.weight(new T.Vector3(5, 0, 0))).toBeGreaterThan(0.5);
  expect(g.weight(new T.Vector3())).toBe(0);
});
it("recycles impacts in a single bounded batch, clips live sprites and expires them", () => {
  const batch = new Particles();
  for (let i = 0; i < 100; i++) batch.emit({}, "Chips", new T.Vector3(), undefined, 32, i);
  batch.tick(0.01, 0, 0);
  expect(batch.count).toBe(capacity);
  batch.tick(0.01, 0, 0, () => false);
  expect(batch.count).toBe(0);
  batch.emit({}, "Fire", new T.Vector3());
  batch.tick(6, 0, 0);
  expect(batch.count).toBe(0);
});
it("publishes only a complete cube and restores XR even on interrupted capture", () => {
  const p = new LocalReflection(),
    model = new T.Group(),
    site0 = site("Probe");
  const renderer = {
    xr: { enabled: true },
    shadowMap: { enabled: true },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget() {},
    clear() {},
    render() {},
  };
  const step = () => p.step(renderer as unknown as T.WebGLRenderer, model, 1, () => [], 0);
  p.schedule(site0);
  for (let i = 0; i < 5; i++) step();
  expect(p.uniforms.roomReady.value).toBe(false);
  step();
  step();
  expect(p.faces).toBe(6);
  const live = p.uniforms.roomCube.value;
  p.schedule(site0);
  renderer.render = () => {
    throw Error("lost");
  };
  step();
  expect(p.uniforms.roomCube.value).toBe(live);
  expect(renderer.xr.enabled && renderer.shadowMap.enabled).toBe(true);
  p.schedule();
  expect(p.uniforms.roomCube.value).toBeNull();
});

it("draws smaller, denser fire with a narrowing plume in the existing pooled batch", () => {
  const fire = pumpCollection.paint.effects!.recipes!.Fire!;
  expect(fire.start).toBeLessThan(300);
  expect(fire.rate).toBeGreaterThanOrEqual(60);
  const batch = new Particles();
  const origin = new T.Vector3();
  batch.emit({}, "Fire", origin, undefined, 72);
  const g = batch.mesh.geometry;
  function footprint() {
    const p = g.getAttribute("centerFX");
    return (
      Array.from({ length: batch.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i))).reduce((a, b) => a + b, 0) /
      batch.count
    );
  }
  batch.tick(0.001, 0, 0);
  const base = footprint();
  expect(batch.count).toBe(72);
  expect(base).toBeGreaterThan(0.08);
  for (let i = 0; i < 26; i++) batch.tick(1 / 60, 0, 0);
  expect(batch.count).toBe(72);
  expect(footprint()).toBeLessThan(base);
  expect(g.getAttribute("centerFX").getY(0)).toBeGreaterThan(0);
  batch.tick(1 / 60, 0, 0, () => false);
  expect(batch.count).toBe(0);
});

it("edits a path, turns collision and crosses each timeline channel once without firing on preview", () => {
  const keys = insertKey(lift, 50)!;
  expect(keys[0].dy).toBe(1500);
  const k = { ...keys[0], dy: 0, turn: 90, signal: 4 };
  const path = track({ ...lift, keys: [k], signal: 5, delay: 100 });
  expect(track(lift)).toEqual(lift);
  expect(insertKey(path, 50)).toBeUndefined();
  expect(() => track({ ...path, keys: [k, k] })).toThrow();
  expect(() => track({ ...path, keys: [{ ...k, at: 0 }] })).toThrow();
  expect(() => track({ ...path, keys: [{ ...k, signal: 20 }] })).toThrow();
  const gate = { ...site("Gate"), track: path };
  const angle = new T.Euler(),
    m = new Motion(gate, new T.Vector3(0, 1, 0), angle);
  const signals: number[] = [];
  const send = (ch: number, on: boolean) => signals.push(on ? ch : -ch);
  m.update(0, false, 0.5, send);
  expect(signals).toEqual([]);
  expect(m.clear(0.75, 0, 0, 1.6)).toBe(true);
  expect(m.clear(0, 0, 0.75, 1.6)).toBe(false);
  expect(angle.y).toBeCloseTo(Math.PI / 2);
  m.update(0.1, true, undefined, send);
  expect(signals).toEqual([]);
  m.update(3, true, undefined, send);
  m.update(1, true, undefined, send);
  expect(signals).toEqual([4, 5]);
  expect(m.target.y).toBeCloseTo(4);
  m.update(4, false, undefined, send);
  expect(signals).toEqual([4, 5, -5, -4]);
  expect(m.target.y).toBeCloseTo(1);
  expect(angle.y).toBeCloseTo(0);
});

it("stops travel while locked and avoids closing on the local player", () => {
  const gate = new Motion(site("Gate"), new T.Vector3(0, 1.1, 0));
  const eye = new T.Vector3(0, 1.7, 0);
  gate.gate(1, true, false, eye);
  expect(gate.state).toBe("LOCKED");
  expect(gate.time).toBe(0);
  gate.gate(0.25, true, true, eye);
  expect(gate.state).toBe("OPENING");
  gate.gate(3, true, true, eye);
  expect(gate.state).toBe("");
  gate.gate(3, false, true, eye);
  expect(gate.state).toBe("BLOCKED");
  gate.gate(0,false,true,eye,undefined,1.65,[],0);
  expect(gate.state).toBe("BLOCKED");
  expect(gate.target.y).toBeCloseTo(4.1);
  eye.x = 3;
  gate.gate(0.25, false, true, eye);
  expect(gate.state).toBe("CLOSING");
  gate.gate(3, false, true, eye);
  expect(gate.target.y).toBeCloseTo(1.1);
});

it("pauses a gate over a tilted crate and resumes without false key crossings", () => {
  const gate = new Motion({...site("Gate"),track:{...lift,keys:[{at:10,dx:0,dy:300,dz:0,signal:7}]}}, new T.Vector3(0,1.1,0));
  const eye = new T.Vector3(4,1.6,0), box = new T.Object3D();
  box.scale.set(0.6,0.6,0.9);
  box.position.set(0.86,0.4,0);
  box.rotation.set(0.7,0.4,0.3);
  const edges:number[] = [];
  const run = (open:boolean) => gate.gate(0.025,open,true,eye,(ch,on)=>edges.push(on ? ch : -ch),1.65,[box]);
  for(let i=0;i<110;i++) run(true);
  for(let i=0;i<110;i++) run(false);
  expect(gate.state).toBe("JAMMED");
  expect(gate.target.y).toBeGreaterThan(1.8);
  expect(edges).toEqual([7]);
  box.visible=false;
  for(let i=0;i<110;i++) run(false);
  expect(gate.time).toBe(0);
  expect(edges).toEqual([7,-7]);
});
