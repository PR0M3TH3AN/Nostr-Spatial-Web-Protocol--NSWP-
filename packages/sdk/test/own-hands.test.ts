/** The visitor's own hands on what they hold: they lie where the fit says, follow the item, and never move it. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands, OWN_HANDS_LAYER, type HeldByMe } from "../src/own-hands.js";
import { itemLight } from "../src/item-light.js";
import { BENDS, ELBOWS, HOLDS } from "../src/own-hands-fits.js";
import { fingerOf, follower, opened, wayOf } from "../src/own-hands-move.js";
import { armOf, between, CHAIN, HAND_LOOKS, holdFor, jointsOf, mirrored, wristOf } from "../src/own-hands-pose.js";

/** A file without its pictures: Node has nothing to open them with. */
const load = async (name: string): Promise<THREE.Object3D> => {
  const b = readFileSync(new URL(`../assets/own-hands/${name}.glb`, import.meta.url));
  const long = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + long).toString("utf8"));
  for (const k of ["images", "textures", "samplers", "materials"]) delete json[k];
  delete json.meshes[0].primitives[0].material;
  let text = JSON.stringify(json);
  text += " ".repeat((4 - (text.length % 4)) % 4);
  const out = Buffer.concat([b.subarray(0, 20), Buffer.from(text), b.subarray(20 + long)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12);
  return (await new GLTFLoader().parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length) as ArrayBuffer, "")).scene;
};
const rifle = HOLDS[0]!;
const grips = rifle.grips.map((at) => ({ at }));

function held(): HeldByMe & { camera: THREE.PerspectiveCamera } {
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 500);
  const model = new THREE.Group();
  model.position.set(0.108003, -0.329621, -0.37078);
  model.rotation.set(0.01, 0.03, 0);
  model.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.27, 0.88), new THREE.MeshStandardMaterial()));
  camera.add(model);
  return { camera, model, size: rifle.size, grips, side: "right" };
}
const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
const meshes = (o: THREE.Object3D): THREE.SkinnedMesh[] => { const all: THREE.SkinnedMesh[] = []; o.traverse((x) => { if ((x as THREE.SkinnedMesh).isSkinnedMesh) all.push(x as THREE.SkinnedMesh); }); return all; };

describe("the holds", () => {
  it("are found by the item's size and grips, and nothing else is given hands", () => {
    expect(holdFor(rifle.size, grips)).toBe(rifle);
    expect(holdFor([0.2, 0.3, 0.2], grips)).toBeNull();
    expect(holdFor(rifle.size, grips.slice(0, 1))).toBeNull();
    expect(holdFor(rifle.size, [{ at: [0.036, 0.09, 0.221] }, grips[1]!])).toBeNull();
  });
  it("say every bend of both hands for every glove, and only the first finger goes to the trigger", () => {
    for (const look of HAND_LOOKS) {
      const { grip, trigger, fore } = rifle.looks[look];
      for (const p of [grip, trigger, fore]) {
        expect(p.bends).toHaveLength(BENDS.length);
        expect(Math.hypot(...p.turn)).toBeCloseTo(1, 4);
      }
      expect(trigger.at).toEqual(grip.at);
      expect(trigger.turn).toEqual(grip.turn);
      grip.bends.forEach((v, i) => { if (!BENDS[i]!.startsWith("index")) expect(trigger.bends[i]).toBe(v); });
      expect(between(grip, trigger, 0)).toBe(grip);
      expect(between(grip, trigger, 1)).toBe(trigger);
    }
  });
});

describe("the files", () => {
  it("hold the kit's joints, and keep to what a pair may weigh and cost", async () => {
    const size = (n: string): number => readFileSync(new URL(`../assets/own-hands/${n}.glb`, import.meta.url)).length;
    const sleeve = meshes(await load("sleeve"))[0]!;
    expect(size("sleeve")).toBeLessThanOrEqual(500_000);
    for (const look of HAND_LOOKS) {
      const file = await load(`glove-${look}`);
      const mesh = meshes(file)[0]!;
      expect(mesh.skeleton.bones.map((b) => b.name).sort()).toEqual(["wrist", "forearm", ...CHAIN.map(([j]) => j)].sort());
      expect(file.getObjectByName("palm")?.parent?.name).toBe("wrist");
      expect(size(`glove-${look}`)).toBeLessThanOrEqual(1_000_000);
      expect((mesh.geometry.index!.count / 3) * 2).toBeLessThanOrEqual(8000);
      expect(2 * (mesh.skeleton.bones.length + sleeve.skeleton.bones.length)).toBeLessThanOrEqual(48);
    }
  });
});

describe("the hands", () => {
  it("lie on the rifle: the skin of the fingertips where the fit put it, on both sides", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    hands.place(h);
    h.camera.updateMatrixWorld(true);
    const inItem = h.model.matrixWorld.clone().invert();
    const tip = (side: string, name: string): THREE.Vector3 => {
      const m = meshes(hands.object).find((x) => x.name.includes("glove") && x.name.endsWith(side))!;
      return new THREE.Vector3().setFromMatrixPosition(m.skeleton.bones.find((b) => b.name === name)!.matrixWorld).applyMatrix4(inItem);
    };
    // The first finger along the guard on the rifle's right; the left hand's fingers up its right side, its thumb on the left.
    expect(tip("right", "index-finger-phalanx-distal").x).toBeGreaterThan(0.02);
    expect(tip("left", "middle-finger-phalanx-distal").x).toBeGreaterThan(0.02);
    expect(tip("left", "thumb-phalanx-distal").x).toBeLessThan(-0.01);
    hands.finger(1);
    hands.place(h);
    h.camera.updateMatrixWorld(true);
    const on = tip("right", "index-finger-phalanx-distal");
    expect(on.z).toBeLessThan(0.16);
    expect(Math.abs(on.y - 0.117)).toBeLessThan(0.012);
  });
  it("carry the fore-end from below: the palm up, the wrist bent back, every finger bent, and clear of the lamp", async () => {
    const h = held();
    h.model.updateMatrix();
    const way = new THREE.Vector3(...ELBOWS.front).transformDirection(h.model.matrix.clone().invert());
    way.x = -way.x;
    for (const look of HAND_LOOKS) {
      const pose = rifle.looks[look].fore;
      const wrist = wristOf(pose);
      const z = new THREE.Vector3().setFromMatrixColumn(wrist, 2);
      expect(new THREE.Vector3().setFromMatrixColumn(wrist, 1).y).toBeLessThan(-0.85);
      const bent = THREE.MathUtils.radToDeg(z.angleTo(new THREE.Vector3().setFromMatrixColumn(armOf(wrist, way, new THREE.Matrix4()), 2)));
      expect(bent).toBeGreaterThan(40);
      expect(bent).toBeLessThan(60);
      for (const f of ["index", "middle", "ring", "pinky"]) for (const k of ["bend", "mid", "end"]) expect(pose.bends[(BENDS as readonly string[]).indexOf(`${f}.${k}`)]).toBeGreaterThan(15);
      const file = await load(`glove-${look}`);
      file.updateMatrixWorld(true);
      const rest = new Map<string, THREE.Matrix4>();
      file.traverse((o) => rest.set(o.name, o.matrixWorld.clone()));
      for (const m of jointsOf(pose.bends, rest).values()) expect(new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(wrist).z).toBeGreaterThan(-0.15);
    }
  });
  it("never move the item, whichever gloves are put on and whatever its place", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    for (const look of [...HAND_LOOKS, "work" as const]) {
      const was = [h.model.position.clone(), h.model.quaternion.clone(), h.model.scale.clone(), h.model.parent, h.model.children.length] as const;
      await hands.wear(look);
      await settle();
      hands.finger(0.5);
      hands.place(h);
      expect(hands.look).toBe(look);
      expect(h.model.position.distanceTo(was[0])).toBeLessThan(1e-9);
      expect(h.model.quaternion.angleTo(was[1])).toBeLessThan(1e-6);
      expect(h.model.scale.equals(was[2])).toBe(true);
      expect(h.model.parent).toBe(was[3]);
      expect(h.model.children).toHaveLength(was[4]);
      // Four meshes and no more, whatever was worn before.
      expect(meshes(hands.object)).toHaveLength(4);
    }
    let inside = false;
    h.model.traverse((o) => { if (o === hands.object) inside = true; });
    hands.object.traverse((o) => { if (o === h.model) inside = true; });
    expect(inside).toBe(false);
  });
  it("are drawn in the visitor's own view only: not in a ray's way, in no shadow, in no other camera", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    hands.place(h);
    const all = meshes(hands.object);
    expect(all).toHaveLength(4);
    const other = new THREE.PerspectiveCamera();
    for (const m of all) {
      expect(m.castShadow).toBe(false);
      expect(m.userData.nswpNoLampShadow).toBe(true);
      expect(m.receiveShadow).toBe(true);
      expect(m.layers.test(h.camera.layers)).toBe(true);
      expect(m.layers.test(other.layers)).toBe(false);
      expect(m.layers.isEnabled(OWN_HANDS_LAYER)).toBe(true);
    }
    h.camera.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0.1, -0.2, -0.4).normalize());
    ray.layers.enableAll();
    expect(ray.intersectObject(hands.object, true)).toHaveLength(0);
  });
  it("take the light of the place as the item in them does", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    itemLight();
    for (const m of meshes(hands.object)) expect((m.material as THREE.Material).customProgramCacheKey()).toContain("nswp-item-light");
  });
  it("aren't there with nothing held, in a headset, or on what they were not fitted to, and then fetch nothing", async () => {
    const h = held();
    let asked = 0;
    const hands = createOwnHands(h.camera, { at: "", load: (n) => (asked++, load(n)) });
    hands.place(null);
    hands.place({ ...h, size: [0.2, 0.2, 0.2] });
    await settle();
    expect(asked).toBe(0);
    expect(hands.shown).toBe(false);
    hands.place(h);
    await settle();
    hands.place(null);
    expect(hands.object.visible).toBe(false);
    h.camera.remove(h.model);
    hands.place(h);
    expect(hands.object.visible).toBe(false);
  });
});

describe("a mirror", () => {
  it("is its own way back, and keeps a turn a turn", () => {
    const m = wristOf(rifle.looks.work.fore);
    const two = mirrored(mirrored(m.clone()));
    m.elements.forEach((v, i) => expect(two.elements[i]).toBeCloseTo(v, 12));
    expect(mirrored(m.clone()).determinant()).toBeCloseTo(1, 5);
  });
  it("starts from the file's own joints with no bend at all", async () => {
    const file = await load("glove-work");
    file.updateMatrixWorld(true);
    const rest = new Map<string, THREE.Matrix4>();
    file.traverse((o) => rest.set(o.name, o.matrixWorld.clone()));
    const flat = jointsOf(BENDS.map(() => 0), rest);
    for (const [j] of CHAIN) flat.get(j)!.elements.forEach((v, i) => expect(v).toBeCloseTo(rest.get(j)!.elements[i]!, 5));
  });
});

/** The rifle's parts as its file has them, with a shot's and a reload's movement of its body and trigger. */
function moving() {
  const h = held();
  const gun = new THREE.Group();
  gun.name = "gun";
  gun.position.set(0.0048, 0.188, 0.435);
  const trigger = new THREE.Group();
  trigger.name = "trigger";
  gun.add(trigger);
  h.model.add(gun);
  return { ...h, gun, trigger };
}
/** The shot of the rifle's own `fire` clip, `t` seconds in. */
function shot(m: ReturnType<typeof moving>, t: number): void {
  const line = (at: number[], v: number[]): number => { let i = 0; while (i < at.length - 2 && t > at[i + 1]!) i++; const k = THREE.MathUtils.clamp((t - at[i]!) / (at[i + 1]! - at[i]!), 0, 1); return v[i]! + (v[i + 1]! - v[i]!) * k; };
  m.gun.rotation.x = 2 * line([0, 0.03, 0.08, 0.16], [0, 0.013, 0.008, 0]);
  m.gun.position.z = 0.435 + line([0, 0.03, 0.16], [0, 0.009, 0]);
  m.trigger.rotation.x = line([0, 0.02, 0.07, 0.13], [0, -0.2446, -0.2446, 0]);
}

describe("a shot", () => {
  it("leaves both palms where they lie on the item to the frame, moves nothing of the item, and comes to rest", async () => {
    const m = moving();
    const hands = createOwnHands(m.camera, { at: "", load });
    hands.place(m, 0);
    await settle();
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) hands.place(m, dt);
    const all = meshes(hands.object).filter((x) => x.name.includes("glove"));
    const wristIn = (x: THREE.SkinnedMesh): THREE.Matrix4 => { m.camera.updateMatrixWorld(true); return m.gun.matrixWorld.clone().invert().multiply(x.skeleton.bones.find((b) => b.name === "wrist")!.matrixWorld); };
    const palms = { right: rifle.palms.main, left: [-rifle.palms.fore[0], rifle.palms.fore[1], rifle.palms.fore[2]] as const };
    const rest = all.map(wristIn);
    const gunRest = m.gun.matrixWorld.clone();
    let gave = 0;
    for (let i = 0; i <= 90; i++) {
      shot(m, i * dt);
      m.model.updateMatrix();
      const was = [m.model.matrix.clone(), m.gun.position.clone(), m.gun.quaternion.clone()] as const;
      hands.place(m, dt);
      expect(m.model.matrix.equals(was[0]) && m.gun.position.equals(was[1]) && m.gun.quaternion.equals(was[2])).toBe(true);
      all.forEach((x, n) => {
        const palm = new THREE.Vector3(...palms[x.name.endsWith("left") ? "left" : "right"]).applyMatrix4(m.model.matrixWorld).applyMatrix4(gunRest.clone().invert());
        const now = palm.clone().applyMatrix4(rest[n]!.clone().invert()).applyMatrix4(wristIn(x));
        expect(now.distanceTo(palm)).toBeLessThan(1e-5);
        gave = Math.max(gave, new THREE.Quaternion().setFromRotationMatrix(wristIn(x)).angleTo(new THREE.Quaternion().setFromRotationMatrix(rest[n]!)));
      });
    }
    // It gives, and no more than a hand that holds on does.
    expect(gave).toBeGreaterThan(0.005);
    expect(gave).toBeLessThan(0.035);
    for (let i = 0; i < 60; i++) hands.place(m, dt);
    all.forEach((x, n) => wristIn(x).elements.forEach((v, i) => expect(v).toBeCloseTo(rest[n]!.elements[i]!, 4)));
  });
  it("has the finger on the trigger whenever it is drawn, a while after, and along the item again then", () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 15]) {
      const f = fingerOf();
      expect(f.tend(0, 0, dt)).toBe(0);
      expect(f.tend(1, 0, dt)).toBe(1);
      let t = dt;
      for (; t < 0.44; t += dt) expect(f.tend(0, 0, dt)).toBe(1);
      for (; t < 0.9; t += dt) f.tend(0, 0, dt);
      expect(f.k).toBe(0);
      // Asked for, as for a careful aim: there and staying.
      for (t = 0; t < 0.2; t += dt) f.tend(0, 1, dt);
      expect(f.k).toBe(1);
    }
  });
});

describe("what follows", () => {
  it("is as far behind at any frame rate, and never runs away", () => {
    const end = [240, 60, 20].map((fps) => {
      const f = follower(2.6, 0.42);
      for (let i = 0; i < fps / 10; i++) f.follow(new THREE.Vector3(0, 0, 0.1 / fps), 1 / fps);
      return f.behind.z;
    });
    expect(Math.abs(end[1]! - end[0]!)).toBeLessThan(0.0002);
    expect(Math.abs(end[2]! - end[0]!)).toBeLessThan(0.0006);
    const f = follower(6.5, 0.5);
    for (let i = 0; i < 400; i++) f.follow(new THREE.Vector3(0.05 * (i % 2 ? 1 : -1), 0, 0), i % 3 ? 0.9 : 0.001);
    expect(f.behind.length()).toBeLessThan(0.2);
  });
});

describe("a reload", () => {
  const { legs } = rifle.reload;
  it("goes from the fore-end to the magazine, a new one, the handle and back, each way from where the last one came to", () => {
    expect(wayOf(legs, null)).toMatchObject({ from: "fore", k: 0, leg: null });
    expect(wayOf(legs, 0)).toMatchObject({ from: "fore", leg: null });
    expect(wayOf(legs, 0.45)).toMatchObject({ from: "magazine", leg: null });
    expect(wayOf(legs, 0.8)).toMatchObject({ from: "taken", to: "fresh" });
    // Along with the new magazine as it goes in, not where it was handed over.
    expect(wayOf(legs, 1.1)).toMatchObject({ from: "magazine", leg: null });
    expect(wayOf(legs, 1.6)).toMatchObject({ from: "handle", leg: null });
    expect(wayOf(legs, 2.19)).toMatchObject({ from: "fore", leg: null });
    legs.forEach((leg, i) => {
      expect(leg.arrives).toBeGreaterThan(leg.leaves);
      if (i) expect(leg.leaves).toBeGreaterThanOrEqual(legs[i - 1]!.arrives);
    });
    expect(opened(0)).toBe(0);
    expect(opened(1)).toBe(0);
  });
  it("is one movement: the hand never jumps, holds the magazine while it is on it, and lies as before when it is over", async () => {
    const m = moving();
    const magazine = new THREE.Group();
    magazine.name = "magazine";
    m.gun.add(magazine);
    const handle = new THREE.Group();
    handle.name = "handle";
    m.gun.add(handle);
    for (const look of HAND_LOOKS) {
      const hands = createOwnHands(m.camera, { at: "", load, look });
      m.model.userData.nswpReload = undefined;
      hands.place(m, 0);
      await settle();
      const dt = 1 / 120;
      for (let i = 0; i < 90; i++) hands.place(m, dt);
      const glove = meshes(hands.object).find((x) => x.name.includes("glove") && x.name.endsWith("left"))!;
      const wrist = (of: THREE.Object3D): THREE.Matrix4 => { m.camera.updateMatrixWorld(true); return of.matrixWorld.clone().invert().multiply(glove.skeleton.bones.find((b) => b.name === "wrist")!.matrixWorld); };
      const rest = wrist(m.model);
      const clock = { time: 0, isRunning: () => true };
      m.model.userData.nswpReload = clock;
      let was = rest;
      let on: THREE.Matrix4 | null = null;
      for (; clock.time < 2.2; clock.time += dt) {
        // As the rifle's clip has them where the hand goes from one to the other: still, but for the magazine and the handle.
        const lie = clock.time < 0.62 ? null : clock.time < 0.98 ? rifle.reload.taken : clock.time < 1.12 ? rifle.reload.fresh : null;
        const goes = (o: THREE.Object3D, l: { at: readonly [number, number, number]; turn: readonly [number, number, number, number] } | null): void => {
          const g = m.gun.matrix.clone().setPosition(m.gun.position);
          (l ? g.clone().invert().multiply(wristOf(l)).multiply(g) : new THREE.Matrix4()).decompose(o.position, o.quaternion, o.scale);
        };
        goes(magazine, lie);
        goes(handle, clock.time > 1.5 && clock.time < 1.74 ? rifle.reload.pulled : null);
        hands.place(m, dt);
        const now = wrist(m.model);
        const step = new THREE.Vector3().setFromMatrixPosition(now).distanceTo(new THREE.Vector3().setFromMatrixPosition(was));
        // Where this rough clip itself puts a part elsewhere from one frame to the next, the hand on it goes along.
        const parts = [0.62, 1.12, 1.5].some((at) => Math.abs(clock.time - at) < dt * 1.5);
        if (!parts) expect(step, `${look} at ${clock.time.toFixed(3)} s`).toBeLessThan(5 * dt);
        was = now;
        if (clock.time > 1.13 && clock.time < 1.2) {
          const lies = wrist(magazine);
          on?.elements.forEach((v, i) => expect(lies.elements[i]).toBeCloseTo(v, 4));
          on = lies;
        }
      }
      m.model.userData.nswpReload = undefined;
      for (let i = 0; i < 120; i++) hands.place(m, dt);
      wrist(m.model).elements.forEach((v, i) => expect(v).toBeCloseTo(rest.elements[i]!, 4));
      hands.dispose();
    }
  });
});
