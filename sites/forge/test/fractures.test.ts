import { it, expect } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";
import { trace } from "../src/voxel/sketch.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { PlacedModels } from "../src/studio-instances.js";
import { site, sites, readEffects } from "../src/fx-data.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import type { WorldKit } from "../../shared/world.js";
import { Dynamics, ready } from "../src/dynamics.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";

const crate = { ...site("Crate"), y: 5400, fracture: 0 };
const step = (s: Dynamics, n: number) => {
  for (let i = 0; i < n; i++) s.advance(1 / 60, () => false);
};
function world(props: Partial<Studio> = {}, items = [crate]) {
  const group = new T.Group(),
    b = new Blockout(new T.Scene(), group, groundMaterial());
  b.soil = () => 4000;
  const models = new PlacedModels(group);
  const fx = new Workshop(
    group,
    b,
    new Stickers(group),
    { context: { state: "suspended" } } as unknown as WorldKit["audio"],
    models,
  );
  b.apply(layout({ ...studio(), ...props, effects: sites(items) }));
  models.apply(b.state.models, () => 4);
  fx.apply(true);
  return { fx, b, sim: new Dynamics(fx, b) };
}
it("batches visual geometry, keeps each ray target, respects burn tint and removes broken targets", async () => {
  await ready;
  const { fx, sim } = world({}, [
    { ...crate, fracture: 5 },
    { ...crate, x: 2000 },
  ]);
  const draws = fx.root.getObjectByName("forge-timber") as T.InstancedMesh;
  const a = fx.fixtures.get(0)! as T.Mesh<T.BoxGeometry, T.MeshLambertMaterial>;
  expect(draws.count).toBe(2);
  fx.root.updateMatrixWorld(true);
  const version = draws.instanceMatrix.version;
  fx.lines();
  expect(draws.instanceMatrix.version).toBe(version);
  const ray = new T.Raycaster(new T.Vector3(0, 5.4, 2), new T.Vector3(0, 0, -1));
  expect(ray.intersectObject(a)[0].object).toBe(a);
  expect(ray.intersectObject(draws)).toHaveLength(0);
  a.material.color.setHex(0x553311);
  fx.lines();
  const color = new T.Color();
  draws.getColorAt(0, color);
  expect(color.getHex()).toBe(0x553311);
  sim.impulse(0, new T.Vector3(6, 0, 0));
  fx.lines();
  sim.visuals(0.02);
  expect(ray.intersectObject(a)).toHaveLength(0);
  expect(draws.count).toBe(1);
  const mat = new T.Matrix4();
  draws.getMatrixAt(0, mat);
  expect(mat.elements[12]).toBe(2);
  expect((fx.root.getObjectByName("forge-boards") as T.InstancedMesh).count).toBe(4);
  sim.dispose();
  fx.lines();
  expect(draws.count).toBe(2);
  expect(fx.root.getObjectByName("forge-boards")).toBeUndefined();
});
it("collides with a traced L floor and rotated boundary, leaving the notch and trigger passable", async () => {
  await ready;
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
    5000,
    3000,
    200,
    "orange",
    1600,
  );
  const zone = { id: "aaaaaaaaaaaa", x: -3000, y: 4000, z: 0, w: 2000, h: 900, d: 1600, channel: 2, yaw: 35 };
  const { sim } = world(
    {
      blocks: [floor],
      zones: [
        { ...zone, kind: "boundary" },
        { ...zone, id: "bbbbbbbbbbbb", kind: "trigger", z: 4000 },
      ],
    },
    [
      [2000, 4500],
      [6000, 4500],
      [-3000, 0],
      [-3000, 4000],
    ].map(([x, z]) => ({ ...crate, x, z, y: 6200 })),
  );
  step(sim, 150);
  expect(sim.contactTriangles).toBeGreaterThan(0);
  for (const [i, y] of [5550, 4350, 5250, 4350].entries()) expect(Math.abs(sim.capture()[i][1] - y)).toBeLessThan(15);
  sim.dispose();
});
it("uses an opt-in full resolution Studio collider and keeps decorative copies passable", async () => {
  await ready;
  const model = lantern();
  model.parts = [{ ...model.parts[0], shape: "Box", y: 100, width: 550, height: 200, depth: 550 }];
  const pose = { x: 0, y: 4000, z: 0, yaw: 28, scale: 300 };
  const models = putModel(putModel(undefined, model, { ...pose, solid: 1 }), model, { ...pose, x: 3000 });
  const { sim } = world({ models }, [crate, { ...crate, x: 3000 }]);
  step(sim, 150);
  expect(sim.contactTriangles).toBe(12);
  expect(sim.capture()[0][1]).toBeCloseTo(4950, -1);
  expect(sim.capture()[1][1]).toBeCloseTo(4350, -1);
  expect(() => putModel(undefined, model, { ...pose, solid: 2 })).toThrow();
  sim.dispose();
});
it("limits debris, collides with the floor and retires bodies without respawning boxes", async () => {
  await ready;
  const { sim } = world(
    {},
    [0, 1, 2, 3].map((i) => ({ ...crate, x: i * 3500, fracture: 3, ...(i === 3 ? { boards: 0 } : {}) })),
  );
  for (let i = 0; i < 4; i++) sim.impulse(i, new T.Vector3(4, 0, 0));
  step(sim, 185);
  const boards = sim.fragments.capture();
  expect(boards).toHaveLength(8);
  for (const [key, remaining, , y] of boards) {
    expect(key).toBeGreaterThanOrEqual(4);
    expect(key).toBeLessThan(12);
    expect(remaining).toBe(535);
    expect(y).toBeGreaterThan(4000);
    expect(y).toBeLessThan(4800);
  }
  step(sim, 536);
  expect(sim.fragments.count).toBe(0);
  expect(sim.capture()).toEqual([[], [], [], []]);
  sim.dispose();
  expect(readEffects({ stamp: { ...crate, boards: 0 } }).stamp?.boards).toBe(0);
  expect(() => sites([{ ...crate, boards: 2 }])).toThrow();
});
it("keeps thrown boards above the terrain across launch angles and tile seams", async () => {
  await ready;
  for (let j = 0; j < 8; j++) {
    const { sim } = world(
      {},
      [0, 1].map((i) => ({ ...crate, x: i * 6000 + 120 * j, fracture: 3, yaw: 17 * j })),
    );
    for (let i = 0; i < 2; i++) sim.impulse(i, new T.Vector3(4, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), j * 0.45));
    step(sim, 300);
    expect(sim.fragments.count).toBe(8);
    expect(Math.min(...sim.fragments.capture().map((r) => r[3]))).toBeGreaterThan(4000);
    sim.dispose();
  }
});
it("hands off the exact broken pose, board spin, and remaining life without replaying a shot", async () => {
  await ready;
  const make = (id: string) => {
    const { sim } = world({}, [{ ...crate, fracture: 3 }]);
    const room = { me: () => id, members: () => [{ pubkey: "a" }, { pubkey: "b" }] };
    let packet: any;
    const peer = new PhysicsRoom(
      {
        jukeboxChannel: () => room,
        say: (_: string, v: unknown) => {
          packet = v;
          return true;
        },
      } as unknown as WorldKit,
      "a".repeat(64),
      1,
      sim,
    );
    const tick = (dt = 0.05) => peer.tick(dt, new T.Vector3(4, 5.5, 0), () => false, true);
    return { tick, sim, peer, last: () => packet };
  };
  const a = make("a"),
    b = make("b");
  a.tick();
  b.tick();
  b.peer.receive("a", a.last());
  b.tick();
  a.sim.impulse(0, new T.Vector3(3, 0, 0));
  for (let i = 0; i < 20; i++) {
    a.tick();
    b.tick();
  }
  const p = a.last(),
    r = p.boards.at(-1)[0];
  expect(validPacket(p, 1)).toBe(true);
  expect(JSON.stringify(p).length).toBeLessThanOrEqual(4096);
  for (const rows of [
    [r, r],
    [[4, ...r.slice(1)]],
    [[0, 721, ...r.slice(2)]],
    [[...r.slice(0, 5), 0, 0, 0, 0, ...r.slice(9)]],
    [[...r, 0]],
    [null],
  ]) {
    expect(validPacket({ ...p, frames: [[[]]], boards: [rows] }, 1)).toBe(false);
  }
  expect(validPacket({ ...p, frames: [[[0, 4000, 0, 0, 0, 0, 1000, 0, 0, 0]]], boards: [[r]] }, 1)).toBe(false);
  b.peer.receive("a", p);
  b.tick();
  b.peer.receive("a", null);
  b.tick(0);
  expect(b.sim.fragments.capture()).toEqual(p.boards.at(-1));
  b.tick();
  expect(b.sim.fragments.capture()[0][1]).toBeLessThan(r[1]);
  expect(b.sim.capture()).toEqual([[]]);
  a.peer.dispose();
  b.peer.dispose();
});
