import { Obstacles } from "../src/cable-path.js";
import { it, expect } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";
import { trace } from "../src/voxel/sketch.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { removeLastCopy } from "../src/fx-tools.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { PlacedModels } from "../src/studio-instances.js";
import { looseProp, site, sites, readEffects, type Site } from "../src/fx-data.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import type { WorldKit } from "../../shared/world.js";
import { Dynamics, ready } from "../src/dynamics.js";
import { PhysicsRoom, validPacket } from "../src/mechanics.js";

const crate = { ...site("Crate"), y: 5400, fracture: 0 };
const step = (s: Dynamics, n: number) => {
  for (let i = 0; i < n; i++) s.advance(1 / 60, () => false);
};
function world(props: Partial<Studio> = {}, items: Site[] = [crate]) {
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

const wire = { ...site("Cable"), x: -2500, y: 5700, end: [5000, 0, 0], tension: 90, slack: 0 };
it("routes all 18 visible segments outside a turned wall and takes up slack above a beam", async () => {
  await ready;
  const zone = {
    id: "aaaaaaaaaaaa",
    kind: "boundary" as const,
    x: 0,
    y: 4000,
    z: 0,
    w: 600,
    h: 1800,
    d: 5000,
    channel: 1,
    yaw: 31,
  };
  const { fx, sim } = world({ zones: [zone] }, [wire, { ...wire, contact: 0 }, { ...wire, y: 6000, slack: 50 }]);
  const [bent, off, loose] = fx.cables;
  expect(bent.route.length()).toBeGreaterThan(5);
  expect(off.route.length()).toBe(5);
  expect(bent.route.towardA.y).toBeGreaterThan(5.8);
  for (const { line } of [bent, loose]) {
    const version = line.instanceMatrix.version;
    fx.lines();
    expect(line.instanceMatrix.version).toBe(version);
    expect(line.count).toBe(18);
    const m = new T.Matrix4();
    for (let i = 0; i < 18; i++) {
      line.getMatrixAt(i, m);
      for (let j = 0; j <= 10; j++) {
        const p = new T.Vector3(0, j * 0.1 - 0.5, 0)
          .applyMatrix4(m)
          .applyAxisAngle(new T.Vector3(0, 1, 0), (-31 * Math.PI) / 180);
        if (Math.abs(p.x) < 0.31) expect(p.y).toBeGreaterThan(5.81);
      }
    }
  }
  sim.dispose();
});
it("follows a sculpted ridge, limits droop and invalidates static contacts on a terrain edit", async () => {
  await ready;
  const { b, fx, sim } = world({}, [wire, { ...wire, slack: 50 }, { ...wire, contact: 0 }]);
  let height = 6500, samples = 0;
  b.soil = x => {
    samples++;
    return Math.max(4000, height - Math.max(0, Math.abs(x) - 350) * 2);
  };
  const commit = () => {
    b.terrainRevision++;
    fx.apply(false);
    fx.lines();
  };
  commit();
  const [taut, loose, off] = fx.cables;
  expect(taut.route.length()).toBeGreaterThan(5);
  expect(taut.route.available).toBeCloseTo(taut.route.length());
  expect(taut.route.towardA.y).toBeGreaterThan(6.5);
  expect(off.route.length()).toBe(5);
  const clear = (line: T.InstancedMesh) => {
    const m = new T.Matrix4();
    for (let i=0; i<18; i++) {
      line.getMatrixAt(i,m);
      for (let j=0; j<=20; j++) {
        const p = new T.Vector3(0,j/20-.5,0).applyMatrix4(m);
        expect(p.y).toBeGreaterThan(b.soil!(p.x*1000,0)/1000);
      }
    }
  };
  clear(taut.line);
  height = 5500;
  commit();
  expect(taut.route.length()).toBe(5);
  expect(loose.route.first.sag).toBeLessThan(.2);
  clear(loose.line);
  samples = 0;
  fx.lines();
  expect(samples).toBe(0);
  sim.dispose();
});
it("avoids resampling fixed pulley spans when only a hanging load moves", async () => {
  await ready;
  const {b, fx, sim} = world({}, [crate, {...wire, pinB: 1, pulley: 2100, second:[2500,2100,0]}]);
  const {route} = fx.cables[0];
  const box = fx.fixtures.get(0)!;
  let samples = 0;
  b.soil = () => { samples++; return 4000; };
  const rest = route.available;
  box.position.x += .5;
  route.update(fx.fixtures);
  expect(samples).toBeGreaterThan(0);
  expect(samples).toBeLessThanOrEqual(4);
  expect(route.available).toBe(rest);
  sim.dispose();
});
it("routes around traced masonry while leaving the entrance open", async () => {
  await ready;
  const room = trace("room", [[-3000,0],[3000,0],[3000,6000],[-3000,6000]],4000,3000,200,"orange",1600);
  room.sketch!.entrance = 0;
  const through = { ...wire, x:0, z:-1500, end:[0,0,3000] };
  const {fx,sim} = world({blocks:[room]}, [through, {...through, x:1800}]);
  expect(fx.cables[0].route.length()).toBe(3);
  expect(fx.cables[1].route.length()).toBeGreaterThan(3);
  sim.dispose();
});
it("contacts the traced L floor only where it exists", async () => {
  await ready;
  const floor = trace("floor", [[0,0],[8000,0],[8000,3000],[4000,3000],[4000,6000],[0,6000]],5000,3000,200,"orange",1600);
  const across = { ...wire, x:6000, y:5100, z:4500, end:[3000,0,0] };
  const {fx,sim} = world({blocks:[floor]}, [across,{...across,x:-1000,end:[6000,0,0]}]);
  expect(fx.cables[0].route.length()).toBe(3);
  expect(fx.cables[1].route.length()).toBeGreaterThan(6);
  expect(fx.cables[1].route.towardA.y).toBeGreaterThan(5.2);
  sim.dispose();
});
it("diverts a vertical hoist to the edge of a traced slab, without moving either pin", async () => {
  await ready;
  const floor = trace("floor", [[-1000,-2000],[1000,-2000],[1000,2000],[-1000,2000]],5000,3000,200,"orange",1600);
  const {fx,sim} = world({blocks:[floor]}, [{...wire, x:0, y:4500, end:[0,1500,0]}]);
  const {route} = fx.cables[0];
  expect(route.length()).toBeGreaterThan(2);
  expect(Math.abs(route.towardA.x)).toBeGreaterThan(1);
  expect(route.towardA.y).toBeLessThan(5);
  expect(route.towardB.y).toBeGreaterThan(5.2);
  expect(route.a.y).toBe(4.5);
  expect(route.b.y).toBe(6);
  sim.dispose();
});
it("routes a taut span over a moving gate, clears it again and keeps the same mesh", async () => {
  await ready;
  const { fx, sim } = world({}, [wire, { ...site("Gate"), yaw: 90, y: 4950, w: 3000 }]);
  const line = fx.cables[0],
    m = fx.fixtures.get(1)!;
  expect(line.route.length()).toBeGreaterThan(5);
  const version = line.line.instanceMatrix.version;
  m.position.y = 9;
  fx.lines();
  expect(line.route.length()).toBe(5);
  expect(line.line.instanceMatrix.version).toBe(version + 1);
  sim.dispose();
});
it("applies torque at a rotating load attachment and validates reusable hitch offsets", async () => {
  await ready;
  for (const side of [-100, 0, 100]) {
    const s = { ...wire, x: 0, y: 9000, hitchB: side, pinB: 1 };
    const { fx, sim } = world({}, [crate, s]);
    const m = fx.fixtures.get(0)!;
    step(sim, 25);
    fx.lines();
    const cable = fx.cables[0].route;
    const p = new T.Vector3(side * 0.0035, 0.35, 0).applyQuaternion(m.quaternion).add(m.position);
    expect(cable.b.distanceTo(p)).toBeLessThan(0.00001);
    if (side) expect(m.quaternion.z * Math.sign(side)).toBeGreaterThan(0.1);
    else expect(m.quaternion.z).toBeCloseTo(0);
    expect(readEffects({ stamp: s }).stamp).toMatchObject({ hitchB: side, pinB: 0 });
    sim.dispose();
  }
  for (const bad of [{ contact: 2 }, { hitchA: -101 }, { hitchB: 101 }])
    expect(() => sites([{ ...wire, ...bad }])).toThrow();
});

it.each([60, 30, 20])("carries and lowers a load at %i Hz and resumes the Studio deck on takeover", async (hz) => {
  await ready;
  const model = lantern();
  model.parts = [{ ...model.parts[0], shape: "Box", x: 0, y: 100, z: 0, width: 600, height: 200, depth: 600 }];
  const track = {
    dx: 0,
    dy: 1500,
    dz: 0,
    duration: 2500,
    delay: 0,
    ease: "Smooth" as const,
    reverse: true,
    turn: 30,
    keys: [{ at: 50, dx: 0, dy: 750, dz: 0, signal: 4 }],
  };
  const pose = { x: 0, y: 4000, z: 0, yaw: 17, scale: 300, channel: 3, solid: 1, track };
  const models = putModel(putModel(undefined, model, pose), model, { ...pose, x: 4000, solid: 0 });
  const { fx, sim } = world({ models }, [crate, { ...crate, x: 4000 }]);
  const events: number[] = [];
  const go = (n: number, on: boolean) => {
    for (let i = 0; i < n; i += 60 / hz) {
      fx.models!.animate(
        1 / hz,
        true,
        () => on,
        undefined,
        undefined,
        (c, on) => events.push(on ? c : -c),
      );
      sim.advance(1 / hz, () => false);
      if (on) expect(Math.abs(sim.capture()[0][1] - (fx.models!.tracks[0]!.target.y * 1000 + 950))).toBeLessThan(30);
    }
  };
  expect(sim.contactTriangles).toBe(12);
  go(90, false);
  expect(sim.capture()[0][1]).toBeCloseTo(4950, -1);
  go(185, true);
  expect(fx.machinePose().studio).toEqual([2500, 2500]);
  expect(events).toEqual([4, 4]);
  expect(sim.capture()[0][1]).toBeCloseTo(6450, -1);
  expect(sim.capture()[1][1]).toBeCloseTo(4350, -1);
  const join = world({ models });
  join.fx.restorePose(fx.machinePose(), new T.Vector3());
  join.sim.restore([sim.capture()[0]], 1);
  join.sim.resume(() => true);
  step(join.sim, 60);
  expect(join.sim.capture()[0][1]).toBeCloseTo(6450, -1);
  expect(join.fx.machinePose().studio).toEqual([2500, 2500]);
  go(180, false);
  expect(sim.capture()[0][1]).toBeCloseTo(4950, -1);
  expect(events).toEqual([4, 4, -4, -4]);
  join.sim.dispose();
  sim.dispose();
});

it("filters a dense 4096-wall layout without rescanning distant boxes on a moving run", () => {
  let calls = 0;
  const b = {
    structureRevision: 0,
    fixedShapes(add: (p: T.Vector3, s: T.Vector3, q: T.Quaternion) => void) {
      calls++;
      const p = new T.Vector3(),
        s = new T.Vector3(0.1, 3, 0.1),
        q = new T.Quaternion();
      for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) add(p.set(i - 32, 4, j - 32), s, q);
    },
  } as unknown as Blockout;
  const obstacles = new Obstacles(b, [], new Map());
  const bounds = new T.Box3(new T.Vector3(-3, 4, -0.15), new T.Vector3(3, 6, 0.15));
  const local = obstacles.nearby(bounds);
  expect(local.length).toBe(7);
  expect(local.map((o) => o.center.x)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  obstacles.refresh([], new Map());
  expect(calls).toBe(1);
  b.structureRevision++;
  obstacles.refresh([], new Map());
  expect(calls).toBe(2);
});

it("pins a body to a single Studio copy through co-op edits and rejects conflicting ownership", () => {
  const model = lantern();
  model.grip = model.parts.find(p => p.name === "Bail")!.id;
  for (const p of model.parts) p.x += 100;
  const pose = { x: 1500, y: 4000, z: 800, scale: 200, yaw: 90 };
  const models = putModel(undefined, model, pose);
  const body = looseProp(models[0].hash,0);
  const before = layout({...studio(),models});
  const after = layout({...before, effects:[{...body, x:-9999,w:3999}, {...site("Cable"),pinB:1}]});
  expect(after.effects![0]).toMatchObject({x:1500,z:600,y:4498,yaw:90,w:528,burn:0,boards:0});
  for (const from of [before,studio()]) {
    expect(applyEdit({...newRecipe(1),studio:from},difference(from,after)).studio).toEqual(after);
  }
  expect(layout(removeLastCopy(after,models[0])).effects).toMatchObject([{kind:"Cable",pinB:0}]);
  expect(readEffects({stamp:body}).stamp?.studioBody).toBeUndefined();
  for (const effects of [[body,body],[looseProp(models[0].hash,1)],[{...body,kind:"Valve"}],[looseProp("f".repeat(64),0)]])
    expect(()=>layout({...before,effects})).toThrow();
  expect(()=>layout({...after,models:putModel(undefined,model,{...pose,solid:1})})).toThrow();
});

it("keeps a loose Studio copy in its LOD batch on pickup, room restore, burn, fracture and reset", async () => {
  await ready;
  const model = lantern(), pose = {x:0,y:4000,z:0,yaw:30,scale:100};
  const models = putModel(putModel(undefined,model,pose),model,{...pose,x:2300});
  const body = {...looseProp(models[0].hash,0),burn:2};
  const {fx,sim} = world({models},[body]);
  const at = (copy: number) => fx.models!.paintTarget({hash:models[0].hash,copy,part:1})!;
  const moving = at(0), still = at(1);
  const start = moving.matrix.clone(), fixed = still.matrix.clone();
  const mesh = fx.fixtures.get(0)!;
  expect(mesh.userData.studioProp).toBe(true);
  expect(fx.root.getObjectByName("forge-timber")).toBeUndefined();
  expect(sim.carry(0,new T.Vector3(0,5.4,-1))).toBe(true);
  step(sim,35);
  fx.lines();
  expect(moving.matrix.elements[13]).toBeGreaterThan(4.3);
  sim.release(0);
  const packet = sim.capture();
  packet[0][10]=1000;
  const peer = world({models},[body]);
  peer.sim.restore(packet,1);
  peer.fx.lines();
  expect(peer.fx.fixtures.get(0)!.userData.burning).toBe(true);
  const other = peer.fx.models!.paintTarget({hash:models[0].hash,copy:0,part:1})!;
  expect(other.matrix.elements[13]).toBeCloseTo(moving.matrix.elements[13],2);
  for (const distance of [1,10,50]) {
    peer.fx.models!.viewer(new T.Vector3(0,5,distance));
    expect(other.visible).toBe(true);
  }
  peer.sim.dispose();
  sim.restore([[]],1);
  fx.lines();
  expect(moving.visible).toBe(false);
  expect(still.visible).toBe(true);
  expect(still.matrix.equals(fixed)).toBe(true);
  sim.dispose();
  fx.lines();
  expect(moving.visible).toBe(true);
  moving.matrix.elements.forEach((v,i)=>expect(v).toBeCloseTo(start.elements[i],6));
});

it("floats a burning Studio prop, quenches it and lets dry heat consume only that copy", async () => {
  await ready;
  const models = putModel(undefined, lantern(), {x:0,y:4000,z:0,yaw:0,scale:100});
  const body = {...looseProp(models[0].hash,0), burn:2, buoyancy:175};
  const {fx,b,sim} = world({models},[body]);
  const mesh = fx.fixtures.get(0)!;
  const part = fx.models!.paintTarget({hash:models[0].hash,copy:0,part:1})!;
  fx.heatAt = () => true;
  step(sim, 35);
  expect(mesh.userData.burning).toBe(true);
  b.water.waterLevel = () => 5000;
  step(sim, 240);
  fx.lines();
  expect(mesh.position.y).toBeGreaterThan(4.75);
  expect(mesh.userData.burning).toBe(false);
  expect(part.visible).toBe(true);
  b.water.waterLevel = () => -Infinity;
  step(sim, 180);
  fx.lines();
  expect(part.visible).toBe(false);
  sim.dispose();
});

it("lifts and tilts a floating crate with the waves, and holds it level on flat water", async () => {
  await ready;
  const { sim, fx, b } = world({ motion: { gravity: 100, buoyancy: 100, swim: false, ground: false } });
  const crateAt = fx.fixtures.get(0)!, tilt = () => crateAt.quaternion.angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), crateAt.rotation.y));
  b.water.surfaceLevel = () => 5000;
  step(sim, 600);
  const rest = crateAt.position.y;
  step(sim, 60);
  expect(crateAt.position.y).toBeCloseTo(rest, 2);
  expect(tilt()).toBeLessThan(0.02);
  // One long wave, 6 m from crest to crest, 40 cm up and down, passing in 4 seconds.
  let time = 0, low = Infinity, high = -Infinity, most = 0, worst = 0;
  const wave = (x: number) => 5000 + 400 * Math.sin((x / 6000 - time / 4) * 2 * Math.PI);
  b.water.surfaceLevel = (x) => wave(x);
  for (let i = 0; i < 1200; i++) {
    time += 1 / 60;
    step(sim, 1);
    if (i < 240) continue;
    low = Math.min(low, crateAt.position.y);
    high = Math.max(high, crateAt.position.y);
    most = Math.max(most, tilt());
    worst = Math.max(worst, Math.abs(crateAt.position.y - rest + 5 - wave(crateAt.position.x * 1000) / 1000));
  }
  expect(high - low).toBeGreaterThan(0.6);
  expect(high - low).toBeLessThan(1);
  expect(worst).toBeLessThan(0.2);
  expect(most).toBeGreaterThan(0.12);
  expect(most).toBeLessThan(0.6);
  sim.dispose();
});
