import * as T from "three";
import { deep, tall, wide } from "../src/air-volume.js";
import { it, expect, vi } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { pumpHouse } from "../src/pump.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { removeFixture, removeLastCopy } from "../src/fx-tools.js";
import { lift } from "../src/timeline.js";
import { angleFrame } from "../src/voxel/frame.js";
import { footprint, layout, studio } from "../src/voxel/studio.js";
import { trace } from "../src/voxel/sketch.js";
import { bakeStroke, connected } from "../src/spread.js";
import { PlacedModels } from "../src/studio-instances.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { FireSurfaces } from "../src/fire-surfaces.js";
import { site, sites, readEffects, preset } from "../src/fx-data.js";
import { Expedition } from "../src/dive.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import type { WorldKit } from "../../shared/world.js";

const paint = { ...site("Paint"), w: 900, y: 4030, growth: 0, path: [[4000, 0, 0]] };
const all = () => true;
const build = () => {
  const group = new T.Group();
  const b = new Blockout(new T.Scene(), group, groundMaterial());
  b.soil = () => 4000;
  return { b, group };
};
it("bakes sloped terrain, stops on a submerged strip and masks without resampling", () => {
  const { b } = build();
  let samples = 0;
  b.bed = (x, z) => {
    samples++;
    return 4000 + 0.12 * x + 0.06 * z;
  };
  b.water.waterLevel = (x) => (x > 3050 ? 5000 : -Infinity);
  const cells = bakeStroke(paint, new FireSurfaces(b));
  const total = samples;
  const wet = connected(cells, all);
  expect(wet.at(-1)!.point.x).toBeGreaterThan(2.5);
  for (const { point: p } of wet) {
    expect(p.y).toBeCloseTo(4.03 + 0.12 * p.x + 0.06 * p.z);
    expect(p.x).toBeLessThanOrEqual(3.05);
  }
  expect(connected(cells, (p) => p.x < 1).length).toBeLessThan(wet.length);
  expect(samples).toBe(total);
  expect(connected(cells, all).length).toBe(wet.length);
});
it("does not jump across a thin traced wall or a ledge, but accepts a free-space stroke", () => {
  const { b } = build();
  const wall = trace(
    "wall",
    [
      [1980, -1400],
      [2010, 0],
      [1980, 1400],
    ],
    4000,
    3000,
    100,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [wall] }));
  const crossed = (c: ReturnType<typeof bakeStroke>) => connected(c, all).some((p) => p.point.x > 2.4);
  expect(crossed(bakeStroke(paint, new FireSurfaces(b)))).toBe(false);
  expect(crossed(bakeStroke(paint))).toBe(true);
  b.apply(layout({ ...studio(), blocks: [] }));
  b.soil = (x) => (x > 1700 ? 1200 : 4000);
  expect(crossed(bakeStroke(paint, new FireSurfaces(b)))).toBe(false);
});
it("follows the triangles of a concave floor and refuses the void in its notch", () => {
  const { b } = build();
  b.soil = () => 0;
  const floor = trace(
    "floor",
    [
      [0, 0],
      [8000, 0],
      [8000, 3000],
      [4000, 3000],
      [4000, 6000],
      [0, 6000],
    ],
    4000,
    3000,
    200,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [floor] }));
  const cells = connected(bakeStroke({ ...paint, x: 1500, y: 4230, z: 4000 }, new FireSurfaces(b)), all);
  expect(cells.length).toBeGreaterThan(20);
  for (const { point: p } of cells) {
    expect(p.x).toBeLessThanOrEqual(4);
    expect(p.y).toBeCloseTo(4.23);
  }
});
it("bounds and preserves kit damage and surface settings", () => {
  const stamp = sites([{ ...paint, damage: 12, follow: 0 }])![0];
  expect(readEffects({ stamp }).stamp).toMatchObject({ ...stamp, y: 0 });
  for (const change of [{ follow: 2 }, { damage: -1 }, { damage: 101 }, { damage: 1.5 }])
    expect(() => sites([{ ...stamp, ...change }])).toThrow();
  const actor = new Expedition();
  actor.advance(2, false, false, 12);
  expect(actor.health).toBe(76);
  actor.advance(2, false, false);
  expect(actor.health).toBe(86);
});
it("uses a single visible light for several fires and only the strongest touching hazard", () => {
  const { b, group } = build();
  group.position.y = -4;
  const stickers = new Stickers(group);
  stickers.deposit = () => {}; // The Pump House browser trial exercises the canvas atlas.
  const fx = new Workshop(group, b, stickers, { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(
    layout({
      ...studio(),
      // A pre-upgrade recipe keeps its original density under the new pool.
      paint: { ...pumpHouse().studio!.paint!, effects: { recipes: { Fire: { ...preset("Fire"), rate: 62 } } } },
      effects: sites([0, 200, 4500].map((x, i) => ({ ...paint, x, damage: 10 * (i + 1), path: [] }))),
    }),
  );
  fx.apply(true);
  const tick = (x: number) => {
    for (let i = 0; i < 15; i++) fx.tick(1 / 60, null, new T.Vector3(x, 5.65, 0), false, true, () => false);
  };
  tick(0);
  expect(fx.lightSource).toBe(0);
  expect(fx.heatRate).toBe(20);
  tick(4.5);
  expect(fx.heatRate).toBe(30);
  expect(fx.lightSource).toBe(2);
  tick(2.4);
  expect(fx.heatRate).toBe(0);
  expect(fx.root.children.filter((m) => m instanceof T.PointLight)).toHaveLength(1);
  expect(fx.batch.count).toBeLessThanOrEqual(256);
});

it("uses the pinned Studio mesh even when the renderer has hidden all copies", () => {
  const { b, group } = build(),
    models = new PlacedModels(group);
  models.apply(putModel(undefined, lantern(), { x: 1500, y: 4000, z: 500, yaw: 45, scale: 100 }), () => 4);
  group.visible = false;
  const surface = new FireSurfaces(b, models);
  const onTop = new T.Vector3(1.52, 4.35, 0.52);
  expect(surface.project(onTop)).toBe(true);
  expect(onTop.y).toBeGreaterThan(4.29);
  expect(surface.blocked(new T.Vector3(-5, 4.05, 0.5), new T.Vector3(7, 4.05, 0.5))).toBe(true);
  expect(surface.blocked(new T.Vector3(7, 5, 0.5), new T.Vector3(-5, 5, 0.5))).toBe(false);
});

it("transfers heat from a burning crate only after ignition, within reach and through open space", () => {
  const { b, group } = build();
  const fx = new Workshop(group, b, new Stickers(group), {
    context: { state: "suspended" },
  } as unknown as WorldKit["audio"]);
  const crate = { ...site("Crate"), x: 1700, y: 4360, z: 0, w: 700, d: 700, h: 700 };
  const wall = trace(
    "wall",
    [
      [1980, -1400],
      [2010, 0],
      [1980, 1400],
    ],
    4000,
    3000,
    100,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [wall], effects: sites([crate, paint]) }));
  fx.apply(true);
  const m = fx.fixtures.get(0)!;
  const near = new T.Vector3(1, 4.36, 0);
  Object.assign(m.userData, { burning: true, burnAge: 0.1 });
  expect(fx.heatAt(near, 0.35)).toBe(false);
  m.userData.burnAge = 1;
  expect(fx.heatAt(near, 0.35)).toBe(true);
  expect(fx.heatAt(near, 0.35, m)).toBe(false);
  expect(fx.heatAt(new T.Vector3(2.4, 4.36, 0), 0.35)).toBe(false);
  expect(fx.heatAt(new T.Vector3(0.1, 4.36, 0), 0.35)).toBe(false);
  m.visible = false;
  expect(fx.heatAt(near, 0.35)).toBe(false);
});

it("paints up a rotated wall from a real editor hit and leaves soot on that face", () => {
  const { b, group } = build();
  const block = footprint("wall", [-2, 4, 0], [2, 4, 0], 1, 3000, 200, "orange");
  block.frame = angleFrame(block, 4500);
  b.apply(layout({ ...studio(), blocks: [block] }));
  b.tool = "effect";
  const stickers = new Stickers(group);
  const marks: Parameters<Stickers["deposit"]>[1] = [];
  stickers.deposit = (_, batch) => { marks.push(...batch); };
  const fx = new Workshop(group, b, stickers, { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  fx.draft = { ...paint, path: [] };
  const outside = new T.Vector3(-1, 4.5, 1);
  const n = new T.Vector3(-1, 0, 1).normalize();
  const start = b.aim(outside, n.clone().negate(), null, false)!.clone();
  expect(b.faceNormal.dot(n)).toBeCloseTo(1);
  fx.beginPaint(start);
  fx.paint(outside.clone().setY(5)); // a stray sample from a different plane
  fx.paint(start.clone().setY(6.8));
  const stroke = sites([fx.stroke!])![0];
  expect(stroke.wallAngle).toBe(3150);
  expect(stroke.path).toEqual([[0, 2300, 0]]);
  expect(readEffects({ stamp: stroke }).stamp).toMatchObject({ wallAngle: 3150, path: stroke.path });
  b.apply(layout({ ...b.state, effects: [stroke] }));
  const cells = connected(bakeStroke(stroke, new FireSurfaces(b)), all);
  expect(cells.some(({ point }) => point.y > 6.7)).toBe(true);
  for (const { point } of cells) {
    expect(point.dot(n)).toBeCloseTo(0.13);
    expect(point.y).toBeLessThanOrEqual(7.001);
  }
  fx.apply(true);
  for (let i = 0; i < 12; i++) fx.tick(1 / 60, null, outside, false, true, () => false);
  expect(marks.length).toBeGreaterThan(0);
  for (const mark of marks) {
    expect(mark.normal).toEqual([-707, 0, 707]);
    expect(new T.Vector3(mark.x, mark.y, mark.z).dot(n)).toBeCloseTo(100, -1);
    expect(mark.soil).toBeUndefined();
  }
});
it("keeps strokes off unsupported gaps, below-water faces and missing walls", () => {
  const { b } = build();
  const wall = (x: number) => footprint("wall", [x, 4, 0], [x + 2, 4, 0], 1, 3000, 200, "orange");
  const s = { ...paint, x: -1000, y: 5500, z: 130, wallAngle: 0 };
  b.apply(layout({ ...studio(), blocks: [wall(-2), wall(0.6)] }));
  const graph = bakeStroke(s, new FireSurfaces(b));
  expect(graph.some(({ point }) => point.x > 1)).toBe(true);
  expect(connected(graph, all).every(({ point }) => point.x <= 0.001)).toBe(true);
  b.water.waterLevel = () => 5600;
  expect(bakeStroke(s, new FireSurfaces(b))).toHaveLength(0);
  b.water.waterLevel = () => -Infinity;
  b.apply(studio());
  expect(bakeStroke(s, new FireSurfaces(b))).toHaveLength(0);
  for (const wallAngle of [-1, 3600, 0.2]) expect(() => sites([{ ...s, wallAngle }])).toThrow();
});
it("bakes bounded upward strokes on traced walls and tests masks without another ray pass", () => {
  const { b } = build();
  const wall = trace("wall", [[0, -1800], [0, 0], [0, 1800]], 4000, 3000, 200, "orange", 1600);
  b.apply(layout({ ...studio(), blocks: [wall] }));
  const s = { ...paint, x: 130, y: 4400, wallAngle: 900, path: [[0, 16000, 0]] };
  const graph = bakeStroke(s, new FireSurfaces(b));
  expect(graph.length).toBeLessThanOrEqual(2048);
  expect(connected(graph, all).some(({ point }) => point.y > 6.5)).toBe(true);
  expect(connected(graph, p => p.y < 5).some(({ point }) => point.y > 5)).toBe(false);
  expect(connected(graph, all).every(({ point }) => point.y <= 7.001)).toBe(true);
});

it("attaches heat to a moving deck, clips to its bounds, and follows a restored playhead", () => {
  const { b, group } = build();
  const deck = { ...site("Lift"), y: 4400, track: { ...lift, turn: 90 } };
  const stickers = new Stickers(group);
  stickers.deposit = () => { throw Error("A moving object must not stain empty space."); };
  const fx = new Workshop(group, b, stickers, { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects: [deck] }));
  fx.apply(true);
  fx.draft = { ...paint, w: 1800, path: [] };
  const o = new T.Vector3(1, 9, 0);
  const down = new T.Vector3(0, -1, 0);
  const obstacle = new T.Vector3(1, 6, 0);
  expect(fx.paintHit.aim(fx.list, fx.fixtures, o, down, obstacle)).toBe(obstacle);
  expect(fx.paintHit.id).toBe(0);
  const hit = fx.paintHit.aim(fx.list, fx.fixtures, o, down, null)!;
  fx.beginPaint(hit);
  const effects = sites([deck, fx.stroke!])!;
  expect(effects[1]).toMatchObject({ support: 1, x: 1000, y: 130, z: 0 });
  expect(readEffects({ stamp: effects[1] }).stamp?.support).toBeUndefined();
  b.apply(layout({ ...studio(), effects }));
  fx.apply(true);
  const tick = (on: boolean, dt = 1 / 60) => fx.tick(dt, null, o, false, true, () => on);
  tick(false);
  const start = new T.Vector3(1, 4.53, 0);
  expect(fx.heatAt(start, 0.03)).toBe(true);
  expect(fx.heatAt(start.clone().setX(1.8), 0.03)).toBe(false);
  const atRest = fx.machinePose();
  for (let i = 0; i < 155; i++) tick(true);
  expect(fx.heatAt(start, 0.03)).toBe(false);
  expect(fx.heatAt(new T.Vector3(0, 7.53, -1), 0.03)).toBe(true);
  fx.restorePose(atRest, o);
  tick(false);
  expect(fx.heatAt(start, 0.03)).toBe(true);
});
it("moves a side stroke with a tilted crate and stops emitting when it fractures", () => {
  const { b, group } = build();
  const crate = { ...site("Crate"), x: 1200, y: 5000, yaw: 90, w: 800, d: 800, h: 800 };
  const fx = new Workshop(group, b, new Stickers(group), { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects: [crate] }));
  fx.apply(true);
  fx.draft = { ...paint, path: [] };
  const o = new T.Vector3(4, 5, 0);
  fx.beginPaint(fx.paintHit.aim(fx.list, fx.fixtures, o, new T.Vector3(-1, 0, 0), null)!);
  expect(fx.stroke).toMatchObject({ support: 1, wallAngle: 0, z: 430 });
  b.apply(layout({ ...studio(), effects: [crate, fx.stroke!] }));
  fx.apply(true);
  const m = fx.fixtures.get(0)!;
  const tick = () => fx.tick(1 / 60, null, o, false, true, () => false);
  tick();
  expect(fx.heatAt(new T.Vector3(1.63, 5, 0), 0.02)).toBe(true);
  m.position.set(-2, 5, -2);
  m.rotation.set(Math.PI / 2, 0, 0);
  const p = new T.Vector3(-2, 4.57, -2);
  tick();
  expect(fx.heatAt(p, 0.02)).toBe(true);
  m.visible = false;
  tick();
  expect(fx.heatAt(p, 0.02)).toBe(false);
  m.visible = true;
  b.water.waterLevel = () => 4700;
  tick();
  b.water.waterLevel = () => -Infinity;
  tick();
  expect(fx.heatAt(p, 0.02)).toBe(false);
  expect(fx.extinguished).toBe(1);
});
it("removes dependent strokes and keeps the remaining bindings stable", () => {
  const list = sites([site("Gate"), { ...paint, support: 1 }, site("Crate"), { ...paint, support: 3 },
    { ...site("Cable"), pinA: 1, pinB: 3 }])!;
  removeFixture(list, 0);
  expect(sites(list)?.map(s => s.kind)).toEqual(["Crate", "Paint", "Cable"]);
  expect(list[1].support).toBe(1);
  expect(list[2]).toMatchObject({ pinA: 0, pinB: 1 });
  for (const support of [0, 2, 3, 4, -1, 1.5]) expect(() => sites([site("Gate"), { ...paint, support }])).toThrow();
});

function studioFire() {
  const { b, group } = build();
  const scene = pumpHouse(true), world = scene.studio!, models = new PlacedModels(group);
  const stickers = new Stickers(group);
  stickers.deposit = () => { throw Error("Moving paint cannot leave a static decal"); };
  const fx = new Workshop(group, b, stickers, {context:{state:"suspended"}} as unknown as WorldKit["audio"], models);
  const setup = (effects: typeof world.effects, ground = true) => {
    b.apply(layout({...studio(), models:world.models, effects}));
    models.apply(b.state.models, () => ground ? 4 : null);
    fx.apply(true);
  };
  const down = new T.Vector3(0,-1,0);
  const aim = (x:number,z:number, ceiling:T.Vector3|null=null) =>
    fx.paintHit.aim(fx.list,fx.fixtures,new T.Vector3(x,9,z),down,ceiling,models);
  fx.draft = {...paint, path:[], w:200, damage:19};
  const tick = (p:T.Vector3) => {
    for (let i=0;i<12;i++) fx.tick(1/60,null,p,false,true,all);
  };
  return {fx, aim, setup, tick, models, world, scene};
}

it("picks the visible Studio deck and follows rotation, scale, scrubbing, LOD and room restoration", () => {
  const {fx,aim,setup,tick,models,world} = studioFire();
  setup([]);
  const over = new T.Vector3(4.2,6,0.96);
  expect(aim(4.2,0.96,over)).toBe(over);
  expect(fx.paintHit.studioFace).toBeUndefined();
  const hit = aim(4.2,0.96)!;
  expect(hit.y).toBeCloseTo(4.0225);
  fx.beginPaint(hit);
  expect(fx.stroke!.studioFace).toEqual({hash:world.models![0].hash,copy:0,part:5});
  expect(fx.stroke!.x).toBe(400);
  fx.paint(aim(4.325,1.485)!); // separate brass stud
  expect(fx.stroke!.path).toHaveLength(0);
  const stroke = fx.stroke!;
  setup([stroke]);
  const start = hit.clone();
  start.y += .03;
  const eye = start.clone().add(new T.Vector3(0,1.65,0));
  tick(eye);
  expect(fx.heatAt(start,.01)).toBe(true);
  expect(fx.heatRate).toBe(19);
  expect(fx.lightSource).toBe(0);
  const saved = fx.machinePose();
  models.viewer(new T.Vector3(60,30,40));
  fx.poseIndex = 0;
  models.animate(0,false,all,fx.pose,50);
  tick(eye);
  expect(fx.heatAt(start,.01)).toBe(false);
  models.animate(3,true,all);
  tick(eye);
  expect(fx.heatAt(start,.01)).toBe(false);
  expect(fx.heatRate).toBe(0);
  const end = new T.Vector3(.4,0,0).applyAxisAngle(new T.Vector3(0,1,0),27*Math.PI/180)
    .add(new T.Vector3(3.8,5.3025,.96));
  expect(fx.heatAt(end,.01)).toBe(true);
  const light = fx.root.children.find(o=>o instanceof T.PointLight)!;
  expect(light.position.x).toBeCloseTo(end.x);
  expect(light.position.z).toBeCloseTo(end.z);
  expect(light.position.y).toBeGreaterThan(end.y+.5);
  fx.restorePose(saved,eye);
  tick(eye);
  expect(fx.heatAt(start,.01)).toBe(true);
  setup([stroke],false);
  tick(eye);
  expect(fx.lightSource).toBe(-1);
  expect(fx.heatAt(new T.Vector3(.4,.1,0),.1)).toBe(false);
  setup([stroke]);
  tick(eye);
  expect(fx.heatAt(start,.01)).toBe(true);
});

it("keeps a curved Studio side attached to its own copy and drops the reference for kit stamps", () => {
  const {world,setup,fx,models,tick} = studioFire();
  const a = world.models![0];
  a.poses.unshift({...a.poses[0],x:-2200});
  setup([]);
  models.apply([a], x=>x<0 ? null : 4);
  const o = new T.Vector3(6,3.15,.96);
  const hit = fx.paintHit.aim([],fx.fixtures,o,new T.Vector3(-1,0,0),null,models)!;
  fx.beginPaint(hit);
  const s = fx.stroke!;
  expect(s.studioFace).toEqual({hash:a.hash,copy:1,part:1});
  expect(s.wallAngle).toBeDefined();
  expect(readEffects({stamp:s}).stamp?.studioFace).toBeUndefined();
  setup([s]);
  tick(o);
  expect(fx.heatAt(hit,.01)).toBe(true);
  models.restore([0,2800]);
  tick(o);
  expect(fx.heatAt(hit,.01)).toBe(false);
  expect(fx.heatAt(hit.clone().add(new T.Vector3(0,1.25,0)),.01)).toBe(true);
});

it("checks part references, round trips co-edits and removes the correct attached strokes with the copy", () => {
  const {scene,world} = studioFire();
  const asset = world.models![0];
  const studioFace = {hash:asset.hash,copy:0,part:5};
  const s = {...paint,studioFace};
  for(const invalid of [{hash:""}, {copy:1}, {copy:0.5}, {part:999}, {hash:"f".repeat(64)}])
    expect(()=>layout({...world,effects:[{...s,studioFace:{...studioFace,...invalid}}]})).toThrow();
  expect(()=>sites([site("Lift"),{...s,support:1}])).toThrow();
  const next = layout({...world,effects:[s,site("Gate"),s,{...site("Cable"),pinA:2}]});
  expect(applyEdit(scene,difference(world,next)).studio).toEqual(next);
  const clean = layout(removeLastCopy(next,asset));
  expect(clean.models).toBeUndefined();
  expect(clean.effects!.map(e=>e.kind)).toEqual(["Gate","Cable"]);
  expect(clean.effects![1].pinA).toBe(1);
  expect(next.effects![3].pinA).toBe(2);
});

it("reports silent receivers once per activation instead of every frame", () => {
  const { b, group } = build();
  const fx = new Workshop(group, b, new Stickers(group), { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects: [{...site("Sound"), channel:3, cue:"Silent"}] }));
  fx.apply(true);
  const errors: string[] = [];
  fx.failure = (ch, source, why) => errors.push([ch, source, why].join(" "));
  const eye = new T.Vector3(0,5,1);
  const tick = (on:boolean) => fx.tick(1/60, null, eye, false, true, () => on);
  for (let i=0;i<72;i++) tick(true);
  expect(errors).toEqual(["3 Sound #1 SILENT"]);
  tick(false);
  tick(true);
  expect(errors).toHaveLength(2);
});

it("bakes fixed valve mounts only when the support or placement changes", () => {
  const { b } = build();
  const wall = footprint("wall", [-2, 4, 0], [2, 4, 0], 1, 3000, 200, "orange");
  const base = layout({ ...studio(), blocks: [wall] });
  b.apply(base);
  const c = b.coatings.shade.contacts;
  const at = () => {
    const p = new T.Vector3(0, 5, .36).sub(c.origin).divide(c.size);
    // The bytes that the walls' picture gets (AirVolume.contacts): x runs fastest, then y, then z.
    return c.snapshot().data[Math.floor(p.x * wide) + wide * (Math.floor(p.y * tall) + tall * Math.floor(p.z * deep))]!;
  };
  const blank = at();
  const wheel = { ...site("Valve"), x: 0, y: 5000, z: 200 };
  const put = (s: typeof wheel) => b.apply(layout({ ...base, effects: [s] }));
  put(wheel);
  expect(at()).toBeGreaterThan(blank + 40);
  const { map } = b.coatings.shade.air, revision = map.version;
  put({ ...wheel, channel: 4, spin: 90 });
  expect(map.version).toBe(revision);
  put({ ...wheel, x: 1600 });
  expect(at()).toBe(blank);
  put({ ...wheel, track: lift });
  expect(at()).toBe(blank);
});

it("shares brass lighting for stationary controls and shades animated controls independently", () => {
  const { b, group } = build();
  const fx = new Workshop(group, b, new Stickers(group), { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects: [
    { ...site("Valve"), y: 5000 }, { ...site("Valve"), x: 1800, y: 5000 },
    { ...site("Valve"), x: -1800, y: 5000, track: lift },
  ] }));
  fx.apply(true);
  const batch = fx.root.getObjectByName("forge-wheels") as T.InstancedMesh;
  expect(batch.count).toBe(2);
  expect(batch.instanceColor).toBeNull();
  for (const m of [batch, fx.fixtures.get(2)!]) {
    expect(m.material).toBeInstanceOf(T.MeshPhongMaterial);
    expect(m.receiveShadow).toBe(true);
  }
  expect(fx.root.children.some(m => m instanceof T.Light)).toBe(false);
});

it("fades point lighting and cached shadows before their cutoffs, keeping the tabletop lit", () => {
  const { b, group } = build();
  const fx = new Workshop(group, b, new Stickers(group), { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  const lamp = { ...site("Lamp"), x:0, y:6000, z:0, h:6000, channel:0 };
  b.apply(layout({ ...studio(), lights:[{ x:0, y:6000, z:0, power:20, range:6000, color:0xffaa88 }], effects:sites([lamp]) }));
  fx.apply(true);
  const spot = fx.root.children.find(o => o instanceof T.SpotLight)!;
  const point = group.children.find(o => o instanceof T.PointLight)!;
  const at = (distance: number, table = false) => {
    const eye = new T.Vector3(distance,6,0);
    b.viewer(eye,table);
    fx.tick(1/72,null,eye,table,false,all);
  };
  at(8);
  expect(spot.shadow.intensity).toBe(1);
  expect(point.intensity).toBe(20);
  const full = spot.intensity;
  at(11.5);
  expect(spot.shadow.intensity).toBeCloseTo(.5);
  at(14.5);
  expect(spot.shadow.intensity).toBe(0);
  expect(spot.castShadow).toBe(true);
  at(26);
  expect(spot.castShadow).toBe(false);
  expect(spot.intensity).toBeCloseTo(full * .5);
  expect(point.intensity).toBe(10);
  at(33);
  expect(spot.intensity + point.intensity).toBe(0);
  at(100,true);
  expect(point.intensity).toBe(20);
  expect(spot.intensity).toBe(full);
});

it("dims the shared fire light in place before handing it to a different fire", () => {
  const { b, group } = build();
  group.position.y = -4;
  const stickers = new Stickers(group);
  stickers.deposit = () => {};
  const fx = new Workshop(group,b,stickers,{ context:{ state:"suspended" } } as unknown as WorldKit["audio"]);
  b.apply(layout({ ...studio(), effects:sites([0, 10000].map(x => ({ ...paint, x, path:[] }))) }));
  fx.apply(true);
  const glow = fx.root.children.find(o => o instanceof T.PointLight)!;
  const tick = (x: number) => fx.tick(1/72,null,new T.Vector3(x,5.65,0),false,true,all);
  for (let i=0; i<24; i++) tick(0);
  expect(glow.intensity).toBeGreaterThan(0);
  for (let i=0; i<36; i++) {
    const prev = glow.intensity;
    tick(10);
    if (glow.position.x > 5) {
      expect(prev).toBe(0);
      expect(glow.intensity).toBeLessThan(1);
      expect(glow.position.x).toBeCloseTo(10);
      return;
    }
    expect(glow.position.x).toBeCloseTo(0);
  }
  throw Error("The shared light never reached the second flame.");
});

it("limits splash support indexing to the water neighbourhood without dropping intersecting copies",()=>{
  const { b, group } = build(), models = new PlacedModels(group);
  models.apply(putModel(undefined, lantern(), { x: 1500, y: 4000, z: 500, yaw: 45, scale: 100 }), () => 4);
  const box=new T.Box3(new T.Vector3(1.5,-Infinity,.5),new T.Vector3(1.6,Infinity,.6));
  const direct=new FireSurfaces(b,models);
  const covered=new FireSurfaces(b,models,box);
  const away=new FireSurfaces(b,models,box.clone().translate(new T.Vector3(20,0,0)));
  const top=direct.support(1.52,.52,6);
  expect(top).toBeGreaterThan(4.2);
  expect(covered.support(1.52,.52,6)).toBe(top);
  expect(away.support(1.52,.52,6)).toBe(4);
});

it("hides stale spray while a region commits and only rebuilds once for the latest revision",()=>{
  const { b, group } = build();
  const fx=new Workshop(group,b,new Stickers(group),{context:{state:"suspended"}} as unknown as WorldKit["audio"]);
  const rebuild=vi.spyOn(b.water.spray,"rebuild");
  const hide=vi.spyOn(b.water.spray,"hide");
  fx.rebuildStrokes(true);
  fx.updateSpray();
  fx.rebuildStrokes(true);
  fx.updateSpray();
  expect(hide).toHaveBeenCalledTimes(2);
  expect(rebuild).not.toHaveBeenCalled();
  fx.updateSpray();
  fx.updateSpray();
  expect(rebuild).toHaveBeenCalledTimes(1);
  fx.rebuildStrokes(true);
  fx.rebuildStrokes();
  fx.updateSpray();
  fx.updateSpray();
  expect(rebuild).toHaveBeenCalledTimes(2);
});

it("leaves the spray alone after a stroke that moved nothing under it, and else makes it anew in a picture of its own",()=>{
  const { b, group } = build();
  const fx=new Workshop(group,b,new Stickers(group),{context:{state:"suspended"}} as unknown as WorldKit["audio"]);
  const rebuild=vi.spyOn(b.water.spray,"rebuild").mockImplementation((_,ground)=>void ground(20000,-8000,9000));
  const hide=vi.spyOn(b.water.spray,"hide"),pictures=()=>{for(let i=0;i<4;i++)fx.updateSpray();};
  const near=(x:number)=>(at:number,z:number)=>Math.hypot(at-x,z+8000)<1000;
  fx.apply(true);
  expect(rebuild).toHaveBeenCalledTimes(1);
  // Far away from the fall.
  fx.apply(false,false,near(60000));
  pictures();
  expect(rebuild).toHaveBeenCalledTimes(1);
  // Under it, and where a rock beside it may stand.
  for(const [i,x] of [20000,22500].entries()){
    fx.apply(false,false,near(x));
    expect(rebuild).toHaveBeenCalledTimes(1+i);
    pictures();
    expect(rebuild).toHaveBeenCalledTimes(2+i);
  }
  // Nobody knows what moved. A far stroke right after it doesn't call it off.
  fx.apply(false);
  fx.apply(false,false,near(60000));
  pictures();
  expect(rebuild).toHaveBeenCalledTimes(4);
  expect(hide).not.toHaveBeenCalled();
});
