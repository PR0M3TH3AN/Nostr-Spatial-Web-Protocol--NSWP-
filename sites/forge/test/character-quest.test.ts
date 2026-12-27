import { beforeAll, expect, it, vi } from "vitest";
import { Group, Matrix4, Vector3 } from "three";
import { chrMovementQuest } from "../src/character-quest.js";
import { ChrActor, ChrMeasures, chrStep } from "../src/character-course.js";
import { entrance } from "../src/entities.js";
import { hillsHeight } from "../src/voxel/field.js";
import type { ChrFigure, ChrSkin } from "../src/character-skin.js";

const chrFigures = new Map<string, ChrFigure>();
const chrIds = ["dog", "spider", "villager", "child", "mara", "tobin"];

// Exercise the worker's real message handler and buffer transfer without
// starting a browser. Subsequent visits reuse the received fixtures.
beforeAll(async () => {
  const thread = {
    onmessage: (_event: { data: string }) => {},
    postMessage(message: { result?: ChrFigure; error?: string }, options?: StructuredSerializeOptions) {
      const { result, error } = structuredClone(message, options);
      if (!result) throw Error(error);
      chrFigures.set(result.id, result);
    },
  };
  vi.stubGlobal("self", thread);
  try {
    await import("../src/figure-worker.js");
    for (const data of chrIds) thread.onmessage({ data });
  } finally {
    vi.unstubAllGlobals();
  }
}, 30000);

function chrWorker(fail?: string) {
  const worker = {
    onmessage: (_event: { data: { result?: ChrFigure; error?: string } }) => {},
    postMessage: vi.fn((id: string) =>
      worker.onmessage({ data: id === fail ? { error: "Missing " + id } : { result: chrFigures.get(id) } }),
    ),
    terminate: vi.fn(),
  };
  return { worker, start: () => worker as unknown as Worker };
}
const chrVisit = () => chrMovementQuest(chrWorker().start);

it("fits the six transferred skins before arrival, with the hub's default entrance on the flat", async () => {
  const { worker, start } = chrWorker();
  const scene = await chrMovementQuest(start);
  const group = new Group(),
    head = new Vector3(0, 1.6, 4);
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(worker.postMessage.mock.calls.flat()).toEqual(chrIds);
  expect(entrance(scene.recipe.studio?.entities)).toMatchObject({ x: 0, z: 4000, yaw: 0 });
  expect(hillsHeight(scene.recipe, 0, 4000)).toBe(0);
  expect(scene.cast.actors.map((a) => a.pose.rig.legs.length)).toEqual([4, 8, 2, 2, 2, 2]);
  expect(scene.cast.batch.skins.map((s) => s.figure.id)).toEqual(chrIds);
  scene.frame(chrStep);
  expect(scene.cast.batch.draws).toBe(0);
  scene.enter({ head }, { group });
  scene.enter({ head }, { group });
  expect(group.children).toHaveLength(1);
  expect(scene.cast.batch.draws).toBe(7);
  for (const binding of scene.cast.batch.bindings) {
    const skin = binding.skin!;
    expect(binding.parts).toHaveLength(0);
    expect(skin.figure).toBe(chrFigures.get(skin.figure.id));
    expect(skin.figure.forward).toBe("+Z");
    expect(skin.meshes.filter((m) => m.visible)).toHaveLength(1);
    expect(skin.meshes[0].geometry.getAttribute("position").array).toBe(skin.figure.levels[0].position);
    for (const joint of skin.figure.joints) {
      expect(binding.actor.pose.rig.bones.find((b) => b.name === joint.name)?.rest).toEqual(joint.rest);
    }
  }
  console.log("At arrival", scene.cast.batch.draws, "draws", scene.cast.batch.triangles, "triangles");
  head.z = 22;
  for (let i = 0; i < 15; i++) scene.frame(chrStep);
  for (const skin of scene.cast.batch.skins) expect(skin.meshes.map((m) => m.visible)).toEqual([false, false, true]);
  const released = vi.fn();
  scene.cast.batch.skins[0].palette.addEventListener("dispose", released);
  scene.dispose();
  scene.frame(chrStep);
  scene.dispose();
  expect(released).toHaveBeenCalledOnce();
  expect(group.children).toHaveLength(0);
});

it("refuses an incomplete cast and closes its worker", async () => {
  const { worker, start } = chrWorker("spider");
  await expect(chrMovementQuest(start)).rejects.toThrow("Missing spider");
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(worker.postMessage.mock.calls.flat()).toEqual(["dog", "spider"]);
});

it("releases a worker that stops responding and lets the hub recover", async () => {
  vi.useFakeTimers();
  try {
    const { worker, start } = chrWorker();
    worker.postMessage.mockImplementation(() => {});
    const failed = expect(chrMovementQuest(start)).rejects.toThrow("Timed out loading dog");
    await vi.advanceTimersByTimeAsync(20000);
    await failed;
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.onmessage).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

// Evaluate a sole vertex through the same joint palette as the skin shader.
// Track only a stationary, flat contact, excluding the shoe's heel/toe roll.
function chrSole(skin: ChrSkin, actor: ChrActor, leg: number, tier: number) {
  const f = actor.pose.walk.feet[leg],
    level = skin.figure.levels[tier];
  const bone = actor.pose.rig.bones[actor.pose.rig.legs[leg].first + 2];
  const joint = skin.figure.joints.findIndex((j) => j.name === bone.name);
  const anchor = new Vector3(),
    pos = new Vector3(),
    m = new Matrix4();
  let offset = -1;
  for (let i = 0; i < level.joint.length; i++) {
    if (level.joint[i] !== joint || level.weight[i] !== 255) continue;
    const n = 3 * (i >> 2);
    if (offset < 0 || level.position[n + 1] < level.position[offset + 1]) offset = n;
  }
  expect(offset, skin.figure.id + " " + bone.name).toBeGreaterThanOrEqual(0);
  let held = false;
  return {
    count: 0,
    slip: 0,
    height: 0,
    lift: 0,
    sample() {
      if (!skin.meshes[tier].visible) {
        held = false;
        return;
      }
      pos.fromArray(level.position, offset).applyMatrix4(m.fromArray(skin.data, 16 * joint));
      if (!f.contact) this.lift = Math.max(this.lift, 1000 * pos.y);
      if (!f.contact || Math.abs(f.pitch) > 1e-6) {
        held = false;
        return;
      }
      if (!held) anchor.copy(pos);
      else {
        this.count++;
        this.slip = Math.max(this.slip, 1000 * pos.distanceTo(anchor));
        this.height = Math.max(this.height, 1000 * Math.abs(pos.y));
      }
      held = true;
    },
  };
}

it("steps every leg, including through turns, with planted contacts on the movement green", async () => {
  const scene = await chrVisit(),
    head = new Vector3(0, 1.65, 4);
  scene.enter({ head }, { group: new Group() });
  const { actors, batch } = scene.cast;
  const measures = actors.map((a) => new ChrMeasures(a.pose));
  const soles = actors.flatMap((a, i) =>
    a.pose.rig.legs.flatMap((_, k) => (i < 2 ? [0, 1] : [1]).map((tier) => chrSole(batch.skins[i], a, k, tier))),
  );

  const samples: number[] = [];
  for (let i = 0; i < 1600; i++) {
    const before = performance.now();
    scene.frame(chrStep);
    if (i >= 160) samples.push(performance.now() - before);
    for (let j = 0; j < actors.length; j++) {
      const p = actors[j].pose;
      measures[j].sample(p);
    }
    for (const s of soles) s.sample();
  }
  const slip = Math.max(...measures.map((m) => m.slipMm));
  const vertexSlip = Math.max(...soles.map((s) => s.slip));
  const height = Math.max(...soles.map((s) => s.height));
  const minLift = Math.min(...soles.map((s) => s.lift));
  console.log("Green", {
    minLift,
    slip,
    vertexSlip,
    height,
    p95ms: samples.sort((a, b) => a - b)[Math.floor(samples.length * 0.95)],
  });
  expect(minLift).toBeGreaterThan(10);
  expect(soles.every((s) => s.count > 10)).toBe(true);
  expect(slip).toBeLessThan(0.001);
  expect(vertexSlip).toBeLessThan(0.01);
  expect(height).toBeLessThan(1);
  scene.dispose();
});

it("walks the actual fitted chains across the slope, uneven ground and stairs in both directions", async () => {
  const scene = await chrVisit();
  for (const actor of scene.cast.actors) {
    const a = new ChrActor(actor.draft),
      measure = new ChrMeasures(a.pose);
    const eye = new Vector3(0, 1.6, 4);
    const frames = Math.ceil((((11.8 + 1.23 - 1.3) * 2) / a.speed + 5) / chrStep);
    for (let i = 0; i < frames; i++) {
      a.route(i * chrStep, eye);
      a.pose.step(a.root, chrStep, a.ground, a.input);
      measure.sample(a.pose);
    }
    console.log(a.figureData!.id, "course mm", measure.slipMm, measure.heightMm, "supported", measure.supportFraction);
    expect(measure.slipMm, a.figureData!.id).toBeLessThan(0.001);
    expect(measure.heightMm, a.figureData!.id).toBeLessThan(0.001);
    expect(measure.supportFraction).toBeGreaterThan(0.75);
  }
  scene.dispose();
});

it("matches the same second at 36, 72 and 90 Hz and bounds a resume", async () => {
  const scene = await chrVisit();
  const head = new Vector3(0, 1.6, 4);
  scene.enter({ head }, { group: new Group() });
  for (let i = 0; i < 72; i++) scene.frame(chrStep);
  for (const hz of [36, 90]) {
    const other = await chrVisit();
    other.enter({ head }, { group: new Group() });
    for (let i = 0; i < hz; i++) other.frame(1 / hz);
    for (let i = 0; i < scene.cast.batch.skins.length; i++) {
      expect(other.cast.batch.skins[i].data).toEqual(scene.cast.batch.skins[i].data);
    }
    other.dispose();
  }
  const dog = scene.cast.actors[0],
    before = { ...dog.root };
  scene.frame(NaN);
  scene.frame(-1);
  expect(dog.root).toEqual(before);
  scene.frame(120);
  expect(Math.hypot(dog.root.x - before.x, dog.root.z - before.z)).toBeLessThan(0.031);
  scene.dispose();
});

it("stops short of a visitor in Forge coordinates and resumes without moving their head", async () => {
  const scene = await chrVisit(),
    group = new Group();
  group.position.set(8, -3, -12);
  group.rotation.y = 0.4;
  const head = group.localToWorld(new Vector3(0, 1.6, 4));
  scene.enter({ head }, { group });
  const dog = scene.cast.actors[0],
    r = dog.root;
  head.copy(group.localToWorld(new Vector3(r.x + Math.sin(r.yaw), 1.6, r.z + Math.cos(r.yaw))));
  const eye = head.clone();
  scene.frame(chrStep);
  const hold = { ...r };
  for (let i = 0; i < 72; i++) scene.frame(chrStep);
  expect(dog.root).toEqual(hold);
  expect(head).toEqual(eye);
  expect(dog.input.look).toBeDefined();
  head.copy(group.localToWorld(new Vector3(0, 1.6, 4)));
  for (let i = 0; i < 72; i++) scene.frame(chrStep);
  expect(Math.hypot(r.x - hold.x, r.z - hold.z)).toBeGreaterThan(0.9);
  scene.dispose();
});
