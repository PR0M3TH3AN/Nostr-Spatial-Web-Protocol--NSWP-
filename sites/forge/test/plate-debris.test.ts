import * as T from "three";
import { expect, it, vi } from "vitest";
import { PlateDebris, plateBodies, platePieces } from "../src/plate-debris.js";
import { Dynamics, ready } from "../src/dynamics.js";
import { Mechanics } from "../src/mechanics.js";
import { plateGeometry } from "../src/plate-geometry.js";
import { plateOptions } from "../src/plate-options.js";
import type { Workshop } from "../src/fx.js";
import type { Blockout } from "../src/blockout.js";
import type { WorldKit } from "../../shared/world.js";

const dt = 1/60, off = () => false, zero = new T.Vector3();
const material = new T.MeshBasicMaterial();
function piece(width = .4, x = 0) {
  const mesh = new T.Mesh(new T.BoxGeometry(width, width * .8, .006), material);
  mesh.position.set(x, 2, 0);
  return mesh;
}
function room() {
  const root = new T.Group(), glass = new PlateDebris(root);
  const fx = { list:[{ kind:"Glass" }], fixtures:new Map(), glassDebris:glass } as unknown as Workshop;
  const b = { halfExtent:32000, state:{motion:{ground:false}},
    fixedShapes(add: (p:T.Vector3, s:T.Vector3, q:T.Quaternion) => void) {
      add(new T.Vector3(0,-.1,0),new T.Vector3(20,.2,20),new T.Quaternion());
    },
  } as unknown as Blockout;
  return { glass, root, fx, b };
}

it("keeps the shared material, spins about the impact and settles in model metres", () => {
  const { glass, root } = room(), a = piece(), b = piece();
  const release = vi.spyOn(a.geometry, "dispose"), shared = vi.spyOn(material, "dispose");
  root.scale.setScalar(7);
  const impulse = new T.Vector3(0,0,2);
  glass.drop(a, new T.Vector3(-.15,2,0), impulse, false, true);
  glass.drop(b, new T.Vector3(.15,2,0), impulse, false, false);
  const floor = vi.fn(() => .25);
  glass.tick(dt, floor);
  expect(floor).toHaveBeenCalledWith(a.position.x, a.position.z, 2);
  expect(a.quaternion.y).toBeGreaterThan(0);
  expect(b.quaternion.y).toBeLessThan(0);
  for (let i=0; i<1000; i++) glass.tick(dt, () => .25);
  expect(root.children).toHaveLength(1);
  expect(a.position.y).toBeCloseTo(.254, 3);
  expect(Math.abs(new T.Vector3(0,0,1).applyQuaternion(a.quaternion).y)).toBeCloseTo(1);
  glass.clear();
  glass.clear();
  expect(release).toHaveBeenCalledOnce();
  expect(shared).not.toHaveBeenCalled();
  shared.mockRestore();
});

it.each([false,true])("splits a hard landing once and keeps the pieces local (Rapier %s)", async rigid => {
  await ready;
  const { fx, b, glass, root } = room();
  const sim = rigid ? new Dynamics(fx,b) : undefined;
  try {
    const parent = piece(), split = vi.fn(() => [-1,1].map(sign => {
      const child = piece(.12);
      child.position.copy(parent.position).x += sign * .07;
      child.userData.splitPlate = split;
      return child;
    }));
    parent.userData.splitPlate = split;
    glass.drop(parent, parent.position, zero, true, true);
    expect(glass.rigidCount).toBe(+rigid);
    const floor = vi.fn(() => 0);
    sim?.advance(dt,off);
    glass.tick(dt, floor);
    expect(floor).toHaveBeenCalledTimes(+!rigid);
    for (let i=0; i<240; i++) { sim?.advance(dt,off); glass.tick(dt, floor); }
    expect(split).toHaveBeenCalledOnce();
    expect(parent.parent).toBeNull();
    expect(root.children).toHaveLength(2);
    expect(glass.rigidCount).toBe(0);
    if (sim) {
      expect(sim.sleeping).toBe(true);
      expect(sim.capture()).toEqual([]);
    }
  } finally { sim?.dispose(); glass.clear(); }
});

it("bounds bodies, visible pieces and buffers, and releases Rapier before a host change", async () => {
  await ready;
  const { fx, b, glass, root } = room(), sim = new Dynamics(fx,b);
  try {
    for (let i=0; i<platePieces; i++) glass.drop(piece(.4,i/2),zero,zero,false,true);
    expect(glass.rigidCount).toBe(plateBodies);
    const first = root.children[0];
    glass.drop(piece(),zero,zero,false,true);
    expect(first.parent).toBeNull();
    expect(root.children).toHaveLength(platePieces);
    const big = piece();
    big.geometry.setAttribute("extra",new T.BufferAttribute(new Float32Array(524288),1));
    const release = vi.spyOn(big.geometry, "dispose");
    glass.drop(big,zero,zero,false,true);
    expect(release).toHaveBeenCalledOnce();
    expect(root.children).toHaveLength(platePieces);
    sim.glassAuthority(false);
    expect(glass.rigidCount).toBe(0);
    sim.glassAuthority(true);
    expect(glass.rigidCount).toBe(plateBodies);
    glass.clear();
    expect(glass.rigidCount).toBe(0);
    expect(root.children).toHaveLength(0);
    sim.advance(dt,off);
    expect(sim.sleeping).toBe(true);
  } finally { sim.dispose(); }
});

it("enables physics in an already running glass-only level without a network simulation", async () => {
  await ready;
  const { fx, b, glass } = room();
  const mechanics = new Mechanics({} as WorldKit,fx,b), prior = plateOptions.enabled;
  const tick = () => mechanics.tick(dt,zero,"room",off,false);
  try {
    plateOptions.enabled = false;
    tick();
    glass.drop(piece(),zero,zero,false,true);
    expect(glass.rigidCount).toBe(0);
    plateOptions.enabled = true;
    tick();
    await vi.waitFor(() => expect(glass.rigidCount).toBe(1));
    expect(mechanics.running).toBe(false);
    plateOptions.enabled = false;
    tick();
    expect(glass.rigidCount).toBe(0);
    plateOptions.enabled = true;
    tick();
    mechanics.endPlay();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(glass.rigidCount).toBe(0);
  } finally { plateOptions.enabled = prior; mechanics.endPlay(); glass.clear(); }
});

it("keeps a cracked, triangular plate on the floor with a single bounded collider", async () => {
  await ready;
  const { fx, b, glass } = room(), sim = new Dynamics(fx,b);
  const geometry = plateGeometry([[{x:-.4,y:-.2},{x:.4,y:-.2},{x:.08,y:.2}]],
    [[{x:-.2,y:-.1},{x:.15,y:.1}]], 1, 1, .006);
  const plate = new T.Mesh(geometry, material);
  plate.position.y = 1.7;
  try {
    expect(geometry.groups).toHaveLength(3);
    glass.drop(plate,plate.position,zero,false,true);
    expect(glass.rigidCount).toBe(1);
    for (let i=0; i<360; i++) sim.advance(dt,off);
    expect(plate.position.y).toBeGreaterThan(-.01);
    expect(plate.position.y).toBeLessThan(.04);
    expect(glass.rigidCount).toBe(0);
    expect(glass.count).toBe(1);
  } finally { sim.dispose(); glass.clear(); }
});
